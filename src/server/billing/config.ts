import type {
  BillingPricing,
  CreditPack,
  Plan,
  PlanInfo,
} from "@/lib/billing/model";
import { baseProductId } from "@/lib/billing/model";

// Monetization rules (PLAN.md Phase 11), in one place, on the server only:
// the app gets them from GET /api/billing. Changing a number here changes
// it everywhere at the next deploy, without an app release. Product ids
// must match the RevenueCat dashboard and the stores (docs/monetization.md).

/** The RevenueCat entitlement both subscriptions unlock. */
export const ENTITLEMENT_ID = "premium";

/** Offerings the app shows: the paywall, and the credit packs. */
export const OFFERINGS = { subscriptions: "default", credits: "credits" } as const;

// Credits are small, whole units priced from what each AI feature really
// costs to run (measured token use on gemini-3.8-flash: a report with a
// minute of video reads ~8k tokens; a Next steps plan with live official
// research reads ~85–110k plus its searches; a document ~1k). Allowances
// and packs are sized so the AI cost stays at or under ~40% of what a
// product earns after the store's cut, even if every credit is used
// (estimated ~$0.028 of AI cost per credit; check the Google Cloud bill).
// Plans are the cheapest credits (~$0.083 each); packs cost more per
// credit because they never expire. A typical incident (a minute of video, a few
// photos, a voice note, then Next steps) uses about 12.

export const PLANS: PlanInfo[] = [
  // 24 credits per weekly billing period.
  { plan: "weekly", productIds: ["chameleon_weekly"], allowance: 24, period: "week" },
  // Billed yearly, 30 credits per month: never 360 at once.
  { plan: "yearly", productIds: ["chameleon_yearly"], allowance: 30, period: "month" },
];

/** One-time credit packs (consumables). Bought credits don't expire. */
export const CREDIT_PACKS: CreditPack[] = [
  { productId: "credits_small", credits: 15 },
  { productId: "credits_medium", credits: 45 },
  { productId: "credits_large", credits: 110 },
];

/**
 * What each AI feature costs. The report covers Steps 4–5 (analysis,
 * report, evidence timeline); Next steps (Step 6) and each written
 * document (Step 7) are their own features, charged when the person asks
 * for them. Checklists, PDF export, places nearby and everything without
 * AI cost nothing. A run that fails gives its credits back.
 *
 * Report: 2 + 1 per started 30 s of video + 1 per started 4 photos + 1 for
 * a voice note. A minute of video, 3 photos and a voice note: 2+2+1+1 = 6.
 * Update: the same media part with a base of 1 (the AI reads it all again).
 */
export const PRICING: BillingPricing = {
  report: { base: 2, videoSecondsPerCredit: 30, photosPerCredit: 4, voiceNote: 1 },
  updateBase: 1,
  guidance: { withSources: 6, basic: 2 },
  document: 1,
};

/**
 * The most credits one account can spend on AI in any 24 hours, whatever
 * it holds: a ceiling on what a misused account or a looping client can
 * cost us (~$4 of AI at the estimate above). Far above real use: a typical
 * incident takes about 12, and the largest pack is 110. Past it, paid AI
 * features wait (429 daily_limit, with when they open again); recording,
 * evidence, reports and emergency numbers never do.
 */
export const DAILY_CREDIT_CEILING = 150;

/** A reservation still open after this long is settled by the sweep. */
export const STALE_CHARGE_MS = 6 * 60 * 60 * 1000;

export function planOf(productId: string | null | undefined): PlanInfo | null {
  if (!productId) return null;
  const id = baseProductId(productId);
  return PLANS.find((p) => p.productIds.includes(id)) ?? null;
}

export function planInfo(plan: Plan): PlanInfo {
  return PLANS.find((p) => p.plan === plan)!;
}

export function packOf(productId: string | null | undefined): CreditPack | null {
  if (!productId) return null;
  const id = baseProductId(productId);
  return CREDIT_PACKS.find((p) => p.productId === id) ?? null;
}
