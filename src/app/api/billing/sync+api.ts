import { authenticate } from "@/server/auth";
import { billingDeps } from "@/server/billing/live";
import { RevenueCatUnavailable } from "@/server/billing/revenuecat";
import { getBillingStatus, syncCustomer } from "@/server/billing/service";
import { LIMITS, rateLimited } from "@/server/rate-limit";
import { capturePaymentError, withSentry } from "@/server/sentry";

// After a purchase or a restore in the app: the server reads the person's
// record from RevenueCat itself (secret key) and updates their plan and
// credits from it. The request body is ignored: the app never says what
// was bought. Webhooks do the same in the background; this makes the
// result visible at once.

export const POST = withSentry("/api/billing/sync", async (request: Request) => {
  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  const limited = await rateLimited(LIMITS.billingSync, auth.userId);
  if (limited) return limited;
  const deps = billingDeps();
  try {
    await syncCustomer(deps, auth.userId);
  } catch (error) {
    if (!(error instanceof RevenueCatUnavailable)) throw error;
    capturePaymentError(error, { operation: "entitlement_check" });
    return Response.json({ error: "Unavailable" }, { status: 503 });
  }
  const status = await getBillingStatus(deps, auth.userId);
  return Response.json(status, { headers: { "Cache-Control": "no-store" } });
});
