import { CREDIT_PACKS, OFFERINGS, PLANS, PRICING } from "@/server/billing/config";
import type { BillingCatalog } from "@/lib/billing/model";
import { clientIp, LIMITS, rateLimited } from "@/server/rate-limit";
import { withSentry } from "@/server/sentry";

// What the plans include and what AI features cost, the same numbers GET
// /api/billing gives an account. Public, for the first-launch journey: being
// upfront about the price mustn't need an account. Nothing about anyone here.

export const GET = withSentry("/api/billing/catalog", async (request: Request) => {
  const limited = await rateLimited(LIMITS.billingCatalog, clientIp(request.headers));
  if (limited) return limited;
  const catalog: BillingCatalog = {
    pricing: PRICING,
    plans: PLANS,
    packs: CREDIT_PACKS,
    offerings: OFFERINGS,
  };
  return Response.json(catalog);
});
