import type { Plan } from "@/lib/billing/model";
import { baseProductId } from "@/lib/billing/model";
import { ENTITLEMENT_ID, planInfo, planOf } from "@/server/billing/config";
import type { SubscriberSnapshot } from "@/server/billing/revenuecat";

// Pure rules: what a RevenueCat customer record means for access, and which
// allowance period the account is in. No storage, no clock of its own (the
// server's time is passed in), so every case can be tested.

/** Our copy of a subscription (a billing_accounts row, dates as ISO). */
export type SubscriptionState = {
  plan: Plan | null;
  productId: string | null;
  store: string | null;
  periodStart: string | null;
  expiresAt: string | null;
  graceExpiresAt: string | null;
  willRenew: boolean;
  billingIssueAt: string | null;
  refundedAt: string | null;
  isSandbox: boolean;
  managementUrl: string | null;
};

export const NO_SUBSCRIPTION: SubscriptionState = {
  plan: null,
  productId: null,
  store: null,
  periodStart: null,
  expiresAt: null,
  graceExpiresAt: null,
  willRenew: false,
  billingIssueAt: null,
  refundedAt: null,
  isSandbox: false,
  managementUrl: null,
};

const after = (iso: string | null, now: Date) =>
  !!iso && Date.parse(iso) > now.getTime();

/**
 * Access to the subscription right now: the paid period, or the grace
 * period the store gives after a failed payment. Cancelling auto-renewal
 * keeps access until the period ends; a refund ends it.
 */
export function isActive(s: SubscriptionState, now: Date): boolean {
  if (!s.plan || s.refundedAt) return false;
  return after(s.expiresAt, now) || after(s.graceExpiresAt, now);
}

/** Inside the period that was actually paid for (not the grace period). */
export function isPaid(s: SubscriptionState, now: Date): boolean {
  return !!s.plan && !s.refundedAt && after(s.expiresAt, now);
}

/**
 * The subscription a RevenueCat customer record describes. The entitlement
 * decides access; the matching subscription gives the period and renewal
 * details. Without an entitlement, the latest known subscription is kept
 * (to say it ended), or nothing.
 */
export function deriveSubscription(snapshot: SubscriberSnapshot): SubscriptionState {
  const known = snapshot.subscriptions.filter((s) => planOf(s.productId));
  const entitlement = snapshot.entitlements[ENTITLEMENT_ID] ?? null;
  const entitled = entitlement
    ? known.find((s) => baseProductId(s.productId) === baseProductId(entitlement.productId))
    : undefined;
  const latest = [...known].sort((a, b) =>
    (b.purchaseDate ?? "").localeCompare(a.purchaseDate ?? ""),
  )[0];
  const sub = entitled ?? latest;
  if (!sub) return { ...NO_SUBSCRIPTION, managementUrl: snapshot.managementUrl };
  const plan = planOf(sub.productId)!.plan;
  const expiresAt = (entitled && entitlement?.expiresDate) || sub.expiresDate;
  const graceExpiresAt =
    (entitled && entitlement?.gracePeriodExpiresDate) || sub.gracePeriodExpiresDate;
  return {
    plan,
    productId: baseProductId(sub.productId),
    store: sub.store,
    periodStart: sub.purchaseDate,
    expiresAt,
    graceExpiresAt,
    willRenew: !sub.unsubscribeDetectedAt && !sub.refundedAt,
    billingIssueAt: sub.billingIssuesDetectedAt,
    refundedAt: sub.refundedAt,
    isSandbox: sub.isSandbox,
    managementUrl: snapshot.managementUrl,
  };
}

/** `date` plus n calendar months (UTC), the day clamped to the month's end. */
export function addMonths(date: Date, n: number): Date {
  const y = date.getUTCFullYear();
  const m = date.getUTCMonth() + n;
  const target = new Date(Date.UTC(y, m, 1));
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return new Date(
    Date.UTC(
      target.getUTCFullYear(),
      target.getUTCMonth(),
      Math.min(date.getUTCDate(), lastDay),
      date.getUTCHours(),
      date.getUTCMinutes(),
      date.getUTCSeconds(),
      date.getUTCMilliseconds(),
    ),
  );
}

export type AllowanceWindow = {
  /** The grant's id: one per account and period, so never granted twice. */
  id: string;
  periodKey: string;
  amount: number;
  start: string;
  end: string;
  /** When the next allowance is due (null if none will come). */
  nextResetAt: string | null;
};

/**
 * The allowance period `now` falls in, while the subscription is paid.
 * Weekly: the billing period itself. Yearly: months counted from the start
 * of the paid year (always from that start, so short months never drift),
 * the last one cut at the year's end. None during a grace period or after
 * the end: credits are never given beyond what was paid for.
 */
export function allowanceWindow(
  userId: string,
  s: SubscriptionState,
  now: Date,
): AllowanceWindow | null {
  if (!isPaid(s, now) || !s.plan || !s.periodStart || !s.expiresAt) return null;
  const start = new Date(s.periodStart);
  const expires = new Date(s.expiresAt);
  if (now < start) return null;
  const { allowance, plan } = planInfo(s.plan);
  const renewal = s.willRenew ? expires.toISOString() : null;

  if (plan === "weekly") {
    return {
      id: `allowance:${userId}:${start.toISOString()}`,
      periodKey: `weekly:${start.toISOString()}`,
      amount: allowance,
      start: start.toISOString(),
      end: expires.toISOString(),
      nextResetAt: renewal,
    };
  }

  let k =
    (now.getUTCFullYear() - start.getUTCFullYear()) * 12 +
    (now.getUTCMonth() - start.getUTCMonth());
  while (k > 0 && addMonths(start, k) > now) k--;
  while (addMonths(start, k + 1) <= now) k++;
  const windowStart = addMonths(start, k);
  const next = addMonths(start, k + 1);
  const end = next < expires ? next : expires;
  return {
    id: `allowance:${userId}:${start.toISOString()}:m${k}`,
    periodKey: `yearly:${start.toISOString()}:m${k}`,
    amount: allowance,
    start: windowStart.toISOString(),
    end: end.toISOString(),
    nextResetAt: next < expires ? next.toISOString() : renewal,
  };
}
