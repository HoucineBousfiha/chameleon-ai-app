// What the billing API returns (GET /api/billing), shared by the app and
// the server. The server decides every number here: plans, allowances,
// costs and balances come from its configuration and its ledger
// (src/server/billing). The app only displays them; it never computes a
// balance or decides whether something is paid for. Prices are never here:
// they come from the store, through RevenueCat, in the person's currency.

export type Plan = "weekly" | "yearly";
export type AllowancePeriod = "week" | "month";

/** An analysis costs more when there's a lot of video to watch. */
export type CostTier = { maxVideoSeconds: number | null; credits: number };

export type BillingPricing = {
  /** First analysis of an incident, by total video length (ascending). */
  analysis: CostTier[];
  /** "Update report": the analysis run again with the person's additions. */
  update: number;
};

export type PlanInfo = {
  plan: Plan;
  productIds: string[];
  allowance: number;
  period: AllowancePeriod;
};

export type CreditPack = { productId: string; credits: number };

export type LedgerItem = {
  type: "grant" | "spend" | "refund" | "expire" | "revoke" | "trial";
  /** Signed credits (0 for the free analysis). */
  amount: number;
  source: "subscription" | "top_up" | "adjustment" | "trial" | null;
  incidentId: string | null;
  at: string;
};

export type SubscriptionView = {
  plan: Plan;
  productId: string;
  store: string | null;
  /** Access now (paid period, or the store's grace period). */
  active: boolean;
  willRenew: boolean;
  /** End of the paid period; the renewal date when it renews. */
  expiresAt: string | null;
  /** A payment failed; access lasts until `graceExpiresAt`. */
  billingIssue: boolean;
  graceExpiresAt: string | null;
  /** The store's page for this subscription, when RevenueCat knows it. */
  managementUrl: string | null;
};

export type BillingStatus = {
  subscription: SubscriptionView | null;
  credits: {
    available: number;
    /** From the subscription allowance; expire at `subscriptionExpiresAt`. */
    subscription: number;
    subscriptionExpiresAt: string | null;
    /** Bought packs: don't expire. */
    topUp: number;
  };
  /** The current allowance, while subscribed. */
  allowance: { amount: number; period: AllowancePeriod } | null;
  /** When the next allowance arrives, if one is due. */
  nextResetAt: string | null;
  /**
   * The free analysis: once per account and once per email address.
   * "used" also when another account (even a deleted one) used one of this
   * account's addresses; "not_eligible" without a verified address, or with
   * only throwaway ones.
   */
  trial: "available" | "in_use" | "used" | "not_eligible";
  pricing: BillingPricing;
  plans: PlanInfo[];
  packs: CreditPack[];
  /** RevenueCat offering ids: the paywall's, and the credit packs'. */
  offerings: { subscriptions: string; credits: string };
  recent: LedgerItem[];
};

/** Why the server didn't start a paid operation (HTTP 402). */
export type PaymentRequired = {
  error: "payment_required";
  /** Never subscribed / subscription ended, or subscribed but out of credits. */
  reason: "subscription_required" | "insufficient_credits";
  cost: number;
  available: number;
  nextResetAt: string | null;
};

/** The operation's price changed since the app showed it (HTTP 409). */
export type CostChanged = { error: "cost_changed"; cost: number };

/** Credits for an analysis of this much video, under the server's tiers. */
export function analysisCost(tiers: CostTier[], videoSeconds: number): number {
  for (const tier of tiers) {
    if (tier.maxVideoSeconds === null || videoSeconds <= tier.maxVideoSeconds) {
      return tier.credits;
    }
  }
  return tiers[tiers.length - 1]?.credits ?? 1;
}

/** Total video length of an incident's evidence, in whole seconds. */
export function videoSecondsOf(
  evidence: { kind: string; durationMs: number | null }[],
): number {
  const ms = evidence
    .filter((e) => e.kind === "video")
    .reduce((sum, e) => sum + (e.durationMs ?? 0), 0);
  return Math.ceil(ms / 1000);
}

/** A RevenueCat product id without Google Play's ":base-plan" suffix. */
export function baseProductId(productId: string): string {
  return productId.split(":")[0];
}
