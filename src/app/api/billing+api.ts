import { authenticate } from "@/server/auth";
import { billingDeps } from "@/server/billing/live";
import { getBillingStatus } from "@/server/billing/service";
import { withSentry } from "@/server/sentry";

// The signed-in person's plan, credits, next reset and free analysis, as
// the server's ledger has them (src/lib/billing/model.ts). Read-only: the
// app can't change a balance or a plan through any route.

export const GET = withSentry("/api/billing", async (request: Request) => {
  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  const status = await getBillingStatus(billingDeps(), auth.userId);
  return Response.json(status, { headers: { "Cache-Control": "no-store" } });
});
