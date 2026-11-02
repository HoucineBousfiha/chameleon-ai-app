import { isAppLanguage } from "@/i18n/languages";
import { authenticate } from "@/server/auth";
import { billingDeps } from "@/server/billing/live";
import { getBillingStatus } from "@/server/billing/service";
import { Sentry, withSentry } from "@/server/sentry";

// The signed-in person's plan, credits, next reset and free analysis, as
// the server's ledger has them (src/lib/billing/model.ts). Read-only: the
// app can't change a balance or a plan through any route.

export const GET = withSentry("/api/billing", async (request: Request) => {
  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  const deps = billingDeps();
  // The app's language, so billing emails arrive in it.
  const lang = new URL(request.url).searchParams.get("lang");
  // Never blocks the status: a failure only means emails use the last language.
  if (isAppLanguage(lang)) {
    await deps.store.saveLanguage(auth.userId, lang, deps.now()).catch((error: unknown) =>
      Sentry.captureException(error, { tags: { feature: "billing" } }),
    );
  }
  const status = await getBillingStatus(deps, auth.userId);
  return Response.json(status, { headers: { "Cache-Control": "no-store" } });
});
