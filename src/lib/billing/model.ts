// What the billing API returns (GET /api/billing), shared by the app and
// the server. The server decides every number here: plans, allowances,
// costs and balances come from its configuration and its ledger
// (src/server/billing). The app only displays them; it never computes a
// balance or decides whether something is paid for. Prices are never here:
// they come from the store, through RevenueCat, in the person's currency.

export type Plan = "weekly" | "yearly";
export type AllowancePeriod = "week" | "month";

/**
 * What each AI feature costs, in whole credits (a balance never shows a
 * fraction). The report is priced by how much the AI has to read: a base
 * for reading the incident and writing, plus the media sent with it.
 */
export type ReportPricing = {
  /** Reading the incident (type, time, place, description) and writing. */
  base: number;
  /** 1 credit per started block of this many seconds of video, all clips together. */
  videoSecondsPerCredit: number;
  /** 1 credit per started group of this many photos. */
  photosPerCredit: number;
  /** A voice note is transcribed first, then read with the rest. */
  voiceNote: number;
};

export type BillingPricing = {
  /** The first report of an incident. */
  report: ReportPricing;
  /**
   * "Update report": the AI reads all the evidence again with the
   * person's additions, so the same media part, with this base instead.
   */
  updateBase: number;
  /** Next steps: a plan checked live against official sources. */
  guidance: {
    /** With a known country: official sources are searched and checked. */
    withSources: number;
    /** Without a country: no research, only general steps. */
    basic: number;
  };
  /** A written document (statement, timeline, complaint), each time it's written. */
  document: number;
};

/** What the AI is sent: decides the report's cost. */
export type MediaSummary = { videoSeconds: number; photos: number; voiceNotes: number };

/** A report's cost, part by part (shown before the tap, and explained). */
export type ReportCost = {
  base: number;
  video: number;
  photos: number;
  voice: number;
  total: number;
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
  /** What a spend paid for. */
  operation: Operation | null;
  incidentId: string | null;
  at: string;
};

/** The paid AI features. */
export type Operation = "analysis" | "update" | "guidance" | "document";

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
  /**
   * The incident the free analysis was used on: its first Next steps plan
   * is free too. Null until the free analysis is used.
   */
  freePlanIncidentId: string | null;
  pricing: BillingPricing;
  plans: PlanInfo[];
  packs: CreditPack[];
  /** RevenueCat offering ids: the paywall's, and the credit packs'. */
  offerings: { subscriptions: string; credits: string };
  recent: LedgerItem[];
};

/** The rules without anyone's account (GET /api/billing/catalog). */
export type BillingCatalog = Pick<BillingStatus, "pricing" | "plans" | "packs" | "offerings">;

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

/** The account reached the day's AI ceiling (HTTP 429); open again after retryAfterS. */
export type DailyLimit = { error: "daily_limit"; retryAfterS: number };

/** Credits for a report (or an update) of this evidence. */
export function reportCost(
  pricing: BillingPricing,
  media: MediaSummary,
  kind: "analysis" | "update",
): ReportCost {
  const r = pricing.report;
  const base = kind === "update" ? pricing.updateBase : r.base;
  const video = media.videoSeconds > 0 ? Math.ceil(media.videoSeconds / r.videoSecondsPerCredit) : 0;
  const photos = media.photos > 0 ? Math.ceil(media.photos / r.photosPerCredit) : 0;
  const voice = media.voiceNotes > 0 ? r.voiceNote : 0;
  return { base, video, photos, voice, total: base + video + photos + voice };
}

/** Credits for a Next steps plan, with or without official sources. */
export function guidanceCost(pricing: BillingPricing, withSources: boolean): number {
  return withSources ? pricing.guidance.withSources : pricing.guidance.basic;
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

/** What an incident's evidence sends to the AI. */
export function mediaOf(evidence: { kind: string; durationMs: number | null }[]): MediaSummary {
  return {
    videoSeconds: videoSecondsOf(evidence),
    photos: evidence.filter((e) => e.kind === "photo").length,
    voiceNotes: evidence.filter((e) => e.kind === "voice").length,
  };
}

/** A RevenueCat product id without Google Play's ":base-plan" suffix. */
export function baseProductId(productId: string): string {
  return productId.split(":")[0];
}

/** GET /api/billing/exchange-rate: 1 `from` = `rate` `to`, as of a day. */
export type ExchangeRate = { from: string; to: string; rate: number; asOf: string };

/** An amount converted for an estimate: rounded, so it doesn't look exact. */
export function estimateInCurrency(amount: number, rate: number, currency: string, locale: string): string {
  const value = amount * rate;
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: value >= 10 ? 0 : 2,
  }).format(value);
}
