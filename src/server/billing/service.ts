import type {
  BillingStatus,
  CostChanged,
  LedgerItem,
  PaymentRequired,
} from "@/lib/billing/model";
import { analysisCost } from "@/lib/billing/model";
import {
  CREDIT_PACKS,
  OFFERINGS,
  PLANS,
  PRICING,
  STALE_CHARGE_MS,
  packOf,
  planInfo,
} from "@/server/billing/config";
import type { TrialIdentity } from "@/server/billing/email-identity";
import type { RevenueCatApi } from "@/server/billing/revenuecat";
import {
  allowanceWindow,
  deriveSubscription,
  isActive,
  type SubscriptionState,
} from "@/server/billing/state";
import type { BillingStore, Funding, Operation, StoredAccount } from "@/server/billing/store";
import type { CreditLedgerRow } from "@/server/db/schema";

// The rules behind billing (PLAN.md Phase 11), apart from HTTP so they can
// be tested. The server is the only authority: the account comes from the
// verified session, purchases from RevenueCat's own records, balances from
// the ledger. Nothing the app sends (a product, an amount, "I'm premium")
// is ever taken as true.

export type BillingDeps = {
  store: BillingStore;
  revenuecat: RevenueCatApi;
  /**
   * Who the account is, for the free analysis (one per email address):
   * its verified addresses, as fingerprints (src/server/billing/email-identity.ts).
   * `fresh` skips any cache: used right before taking the free analysis.
   */
  identity: { trialIdentity(userId: string, fresh: boolean): Promise<TrialIdentity> };
  now(): Date;
};

/** One charge per analysis run: retries and repeats find the same one. */
export const chargeIdOf = (incidentId: string, version: number) =>
  `analysis:${incidentId}:v${version}`;

/**
 * Brings the account up to date with the clock: writes off expired
 * credits and grants the current allowance period if it hasn't been yet
 * (idempotent: one grant per period). Called before every balance read and
 * every charge, and by the daily sweep, so a yearly subscriber's monthly
 * credits arrive without any event from the store.
 */
export async function refreshAccount(
  deps: BillingDeps,
  userId: string,
): Promise<StoredAccount> {
  const now = deps.now();
  const account = await deps.store.getAccount(userId);
  await deps.store.expire(userId, now);
  const window = allowanceWindow(userId, account, now);
  if (window) {
    await deps.store.grant({
      id: window.id,
      userId,
      source: "subscription",
      amount: window.amount,
      startsAt: window.start,
      expiresAt: window.end,
      periodKey: window.periodKey,
      productId: account.productId,
      transactionId: null,
      at: now,
    });
  }
  return account;
}

function nextReset(userId: string, s: SubscriptionState, now: Date): string | null {
  return isActive(s, now) ? (allowanceWindow(userId, s, now)?.nextResetAt ?? null) : null;
}

function ledgerItem(row: CreditLedgerRow): LedgerItem | null {
  const at = row.createdAt.toISOString();
  const source = (row.source as LedgerItem["source"]) ?? null;
  switch (row.type) {
    case "grant":
      return { type: "grant", amount: row.amount, source, incidentId: null, at };
    case "reserve":
      return { type: "spend", amount: row.amount, source: null, incidentId: row.incidentId, at };
    case "release":
      return row.amount > 0
        ? { type: "refund", amount: row.amount, source: null, incidentId: row.incidentId, at }
        : null;
    case "expire":
      return { type: "expire", amount: row.amount, source, incidentId: null, at };
    case "revoke":
      return { type: "revoke", amount: row.amount, source, incidentId: null, at };
    case "trial_consume":
      return { type: "trial", amount: 0, source: "trial", incidentId: row.incidentId, at };
    default:
      // Captures and trial holds change nothing the person needs to see.
      return null;
  }
}

/** The free analysis as the person sees it: this account's, and their addresses'. */
async function trialView(deps: BillingDeps, account: StoredAccount): Promise<BillingStatus["trial"]> {
  if (account.trialStatus === "consumed") return "used";
  if (account.trialStatus === "reserved") return "in_use";
  const identity = await deps.identity.trialIdentity(account.userId, false);
  if (!identity.eligible) return "not_eligible";
  return (await deps.store.emailTrialTaken(account.userId, identity.fingerprints))
    ? "used"
    : "available";
}

/** GET /api/billing: plan, credits, next reset, trial, prices' rules. */
export async function getBillingStatus(
  deps: BillingDeps,
  userId: string,
): Promise<BillingStatus> {
  const account = await refreshAccount(deps, userId);
  const now = deps.now();
  const balances = await deps.store.balances(userId, now);
  const active = isActive(account, now);
  const recent = (await deps.store.recentLedger(userId, 30))
    .map(ledgerItem)
    .filter((item): item is LedgerItem => item !== null)
    .slice(0, 15);
  const plan = account.plan ? planInfo(account.plan) : null;
  return {
    subscription:
      account.plan && account.productId
        ? {
            plan: account.plan,
            productId: account.productId,
            store: account.store,
            active,
            willRenew: active && account.willRenew,
            expiresAt: account.expiresAt,
            billingIssue: !!account.billingIssueAt && active,
            graceExpiresAt: account.graceExpiresAt,
            managementUrl: account.managementUrl,
          }
        : null,
    credits: {
      available: balances.subscription + balances.topUp,
      subscription: balances.subscription,
      subscriptionExpiresAt: balances.subscriptionExpiresAt,
      topUp: balances.topUp,
    },
    allowance: active && plan ? { amount: plan.allowance, period: plan.period } : null,
    nextResetAt: nextReset(userId, account, now),
    trial: await trialView(deps, account),
    pricing: PRICING,
    plans: PLANS,
    packs: CREDIT_PACKS,
    offerings: OFFERINGS,
    recent,
  };
}

/** Gives a bought pack's credits once per store transaction. */
export async function grantTopUp(
  deps: BillingDeps,
  userId: string,
  productId: string,
  transactionId: string,
  purchasedAt: string | null,
): Promise<"granted" | "duplicate" | "unknown_product"> {
  const pack = packOf(productId);
  if (!pack) return "unknown_product";
  const now = deps.now();
  const granted = await deps.store.grant({
    id: `topup:${transactionId}`,
    userId,
    source: "top_up",
    amount: pack.credits,
    startsAt: purchasedAt ?? now.toISOString(),
    expiresAt: null,
    periodKey: null,
    productId: pack.productId,
    transactionId,
    at: now,
  });
  return granted ? "granted" : "duplicate";
}

/**
 * Refreshes the account from RevenueCat's record (after a purchase, a
 * restore, or any webhook). A subscription that ended early (refund,
 * revocation) loses the credits of the period it no longer covers; packs
 * RevenueCat lists with their store transaction are granted (each once).
 */
export async function syncCustomer(deps: BillingDeps, userId: string) {
  const snapshot = await deps.revenuecat.subscriber(userId);
  const now = deps.now();
  const subscription = deriveSubscription(snapshot);
  await deps.store.saveSubscription(userId, subscription, now);
  if (!isActive(subscription, now)) {
    for (const grantId of await deps.store.liveSubscriptionGrants(userId, now)) {
      await deps.store.revoke(
        grantId,
        subscription.refundedAt ? "subscription_refunded" : "subscription_ended",
        now,
      );
    }
  }
  let topUps = 0;
  for (const purchase of snapshot.nonSubscriptions) {
    // Without the store's transaction id it can't be matched with the
    // webhook's: the webhook grants it instead, so it's never doubled.
    if (!purchase.storeTransactionId) continue;
    const result = await grantTopUp(
      deps,
      userId,
      purchase.productId,
      purchase.storeTransactionId,
      purchase.purchaseDate,
    );
    if (result === "granted") topUps++;
  }
  await refreshAccount(deps, userId);
  return { plan: subscription.plan, active: isActive(subscription, now), topUps };
}

export type AuthorizeInput = {
  userId: string;
  incidentId: string;
  version: number;
  operation: Operation;
  videoSeconds: number;
  /** What the app showed the person; null from older app versions. */
  expectedCost: number | null;
};

export type AuthorizeResult =
  | { kind: "ok"; chargeId: string; funding: Funding; cost: number }
  | { kind: "payment_required"; body: PaymentRequired }
  | { kind: "cost_changed"; body: CostChanged };

export function operationCost(operation: Operation, videoSeconds: number) {
  return operation === "update" ? PRICING.update : analysisCost(PRICING.analysis, videoSeconds);
}

/**
 * Pays for one analysis run before it's queued: the free analysis (first
 * analysis of an incident only), else credits. Never more than the cost
 * the person was shown.
 */
export async function authorizeOperation(
  deps: BillingDeps,
  input: AuthorizeInput,
): Promise<AuthorizeResult> {
  const cost = operationCost(input.operation, input.videoSeconds);
  if (input.expectedCost !== null && cost > input.expectedCost) {
    return { kind: "cost_changed", body: { error: "cost_changed", cost } };
  }
  const account = await refreshAccount(deps, input.userId);
  const chargeId = chargeIdOf(input.incidentId, input.version);
  // The free analysis is one per account and one per email address: it's
  // only offered with the account's verified addresses, read fresh.
  const useTrial = input.operation === "analysis" && account.trialStatus !== "consumed";
  const identity = useTrial
    ? await deps.identity.trialIdentity(input.userId, true)
    : null;
  const now = deps.now();
  const funding = await deps.store.authorize({
    chargeId,
    userId: input.userId,
    incidentId: input.incidentId,
    operation: input.operation,
    cost,
    useTrial: !!identity?.eligible,
    fingerprints: identity?.fingerprints ?? [],
    at: now,
  });
  if (funding !== "insufficient") return { kind: "ok", chargeId, funding, cost };
  const balances = await deps.store.balances(input.userId, now);
  return {
    kind: "payment_required",
    body: {
      error: "payment_required",
      reason: isActive(account, now) ? "insufficient_credits" : "subscription_required",
      cost,
      available: balances.subscription + balances.topUp,
      nextResetAt: nextReset(input.userId, account, now),
    },
  };
}

/** The run ended: final payment on success, everything back otherwise. */
export async function settleOperation(
  deps: BillingDeps,
  chargeId: string,
  outcome: { success: true } | { success: false; reason: string },
) {
  return outcome.success
    ? deps.store.capture(chargeId, deps.now())
    : deps.store.release(chargeId, outcome.reason, deps.now());
}

/**
 * Daily (and safe to run any time): settles reservations a crashed or lost
 * run left open, writes off expired credits and grants due allowances.
 * `runStatus` tells whether the run behind a charge finished with a report.
 */
export async function sweepBilling(
  deps: BillingDeps,
  runStatus: (incidentId: string, version: number) => Promise<"completed" | "running" | "other">,
) {
  const now = deps.now();
  let settled = 0;
  for (const charge of await deps.store.staleCharges(new Date(now.getTime() - STALE_CHARGE_MS))) {
    const match = /^analysis:(.+):v(\d+)$/.exec(charge.id);
    const status = match ? await runStatus(match[1], Number(match[2])) : "other";
    if (status === "running") continue;
    await settleOperation(
      deps,
      charge.id,
      status === "completed" ? { success: true } : { success: false, reason: "abandoned" },
    );
    settled++;
  }
  let refreshed = 0;
  for (const userId of await deps.store.accountsToRefresh(now)) {
    await refreshAccount(deps, userId);
    refreshed++;
  }
  return { settled, refreshed };
}
