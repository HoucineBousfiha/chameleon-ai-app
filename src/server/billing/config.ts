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

export const PLANS: PlanInfo[] = [
  // 10 credits per weekly billing period.
  { plan: "weekly", productIds: ["chameleon_weekly"], allowance: 10, period: "week" },
  // Billed yearly, 30 credits per month: never 360 at once.
  { plan: "yearly", productIds: ["chameleon_yearly"], allowance: 30, period: "month" },
];

/** One-time credit packs (consumables). Bought credits don't expire. */
export const CREDIT_PACKS: CreditPack[] = [
  { productId: "credits_small", credits: 5 },
  { productId: "credits_medium", credits: 15 },
  { productId: "credits_large", credits: 40 },
];

/**
 * What one operation costs. One standard analysis covers Step 4 (analysis),
 * Step 5 (report and evidence timeline) and Steps 6–7 (Next steps and its
 * documents) for that incident: internal stages are never charged apart.
 * Up to 2 min of video (two full clips): 1 credit; up to 5 min: 2; more: 3.
 */
export const PRICING: BillingPricing = {
  analysis: [
    { maxVideoSeconds: 120, credits: 1 },
    { maxVideoSeconds: 300, credits: 2 },
    { maxVideoSeconds: null, credits: 3 },
  ],
  update: 1,
};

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
