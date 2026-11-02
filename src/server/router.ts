import * as accountDelete from "@/server/routes/api/account/delete";
import * as accountDisclaimer from "@/server/routes/api/account/disclaimer";
import * as accountExport from "@/server/routes/api/account/export";
import * as accountPreferences from "@/server/routes/api/account/preferences";
import * as billing from "@/server/routes/api/billing";
import * as billingCatalog from "@/server/routes/api/billing/catalog";
import * as billingExchangeRate from "@/server/routes/api/billing/exchange-rate";
import * as billingSync from "@/server/routes/api/billing/sync";
import * as events from "@/server/routes/api/events";
import * as incidents from "@/server/routes/api/incidents";
import * as incidentsId from "@/server/routes/api/incidents/[id]";
import * as incidentsIdAnalyze from "@/server/routes/api/incidents/[id]/analyze";
import * as incidentsIdAnswers from "@/server/routes/api/incidents/[id]/answers";
import * as incidentsIdCustody from "@/server/routes/api/incidents/[id]/custody";
import * as incidentsIdDocumentsKind from "@/server/routes/api/incidents/[id]/documents/[kind]";
import * as incidentsIdEmail from "@/server/routes/api/incidents/[id]/email";
import * as incidentsIdEvidenceEvidenceId from "@/server/routes/api/incidents/[id]/evidence/[evidenceId]";
import * as incidentsIdGuidance from "@/server/routes/api/incidents/[id]/guidance";
import * as incidentsIdGuidanceAnswers from "@/server/routes/api/incidents/[id]/guidance/answers";
import * as incidentsIdGuidanceProgress from "@/server/routes/api/incidents/[id]/guidance/progress";
import * as incidentsIdUploads from "@/server/routes/api/incidents/[id]/uploads";
import * as incidentsAnalysis from "@/server/routes/api/incidents/analysis";
import * as incidentsStatuses from "@/server/routes/api/incidents/statuses";
import * as inngest from "@/server/routes/api/inngest";
import * as notifications from "@/server/routes/api/notifications";
import * as onboardingPersonalize from "@/server/routes/api/onboarding/personalize";
import * as placesGeocode from "@/server/routes/api/places/geocode";
import * as placesNearby from "@/server/routes/api/places/nearby";
import * as pushTokens from "@/server/routes/api/push/tokens";
import * as region from "@/server/routes/api/region";
import * as vaultBackup from "@/server/routes/api/vault/backup";
import * as webhooksClerk from "@/server/routes/api/webhooks/clerk";
import * as webhooksRevenuecat from "@/server/routes/api/webhooks/revenuecat";

// Every API route, in one bundle. Expo bundles each `+api.ts` file separately,
// with its own copy of every library, which is too much for the server to load
// (EAS Hosting: "Script startup exceeded CPU time limit"). So there is one
// route, src/app/api/[...path]+api.ts, and it dispatches here. To add a route:
// put its handlers in src/server/routes/api/ and add the file to this table.

export const HTTP_METHODS = ["GET", "POST", "PUT", "PATCH", "DELETE"] as const;
type HttpMethod = (typeof HTTP_METHODS)[number];

type Handler = (
  request: Request,
  params: Record<string, string>,
) => Response | Promise<Response>;
type RouteModule = Partial<Record<HttpMethod, Handler>>;

export const ROUTES: Record<string, RouteModule> = {
  "account/delete": accountDelete,
  "account/disclaimer": accountDisclaimer,
  "account/export": accountExport,
  "account/preferences": accountPreferences,
  "billing": billing,
  "billing/catalog": billingCatalog,
  "billing/exchange-rate": billingExchangeRate,
  "billing/sync": billingSync,
  "events": events,
  "incidents": incidents,
  "incidents/[id]": incidentsId,
  "incidents/[id]/analyze": incidentsIdAnalyze,
  "incidents/[id]/answers": incidentsIdAnswers,
  "incidents/[id]/custody": incidentsIdCustody,
  "incidents/[id]/documents/[kind]": incidentsIdDocumentsKind,
  "incidents/[id]/email": incidentsIdEmail,
  "incidents/[id]/evidence/[evidenceId]": incidentsIdEvidenceEvidenceId,
  "incidents/[id]/guidance": incidentsIdGuidance,
  "incidents/[id]/guidance/answers": incidentsIdGuidanceAnswers,
  "incidents/[id]/guidance/progress": incidentsIdGuidanceProgress,
  "incidents/[id]/uploads": incidentsIdUploads,
  "incidents/analysis": incidentsAnalysis,
  "incidents/statuses": incidentsStatuses,
  "inngest": inngest,
  "notifications": notifications,
  "onboarding/personalize": onboardingPersonalize,
  "places/geocode": placesGeocode,
  "places/nearby": placesNearby,
  "push/tokens": pushTokens,
  "region": region,
  "vault/backup": vaultBackup,
  "webhooks/clerk": webhooksClerk,
  "webhooks/revenuecat": webhooksRevenuecat,
};

const DYNAMIC_ROUTES = Object.keys(ROUTES)
  .filter((pattern) => pattern.includes("["))
  .map((pattern) => ({ pattern, segments: pattern.split("/") }));

/** The route for a path after `/api/`. An exact path wins over a `[param]` one. */
export function matchRoute(
  path: string,
): { route: RouteModule; params: Record<string, string> } | null {
  const exact = Object.hasOwn(ROUTES, path) ? ROUTES[path] : undefined;
  if (exact && !path.includes("[")) return { route: exact, params: {} };

  const parts = path.split("/");
  for (const { pattern, segments } of DYNAMIC_ROUTES) {
    if (segments.length !== parts.length) continue;
    const params: Record<string, string> = {};
    const matches = segments.every((segment, i) => {
      if (!segment.startsWith("[")) return segment === parts[i];
      if (!parts[i]) return false;
      params[segment.slice(1, -1)] = parts[i];
      return true;
    });
    if (matches) return { route: ROUTES[pattern], params };
  }
  return null;
}

function decodePath(pathname: string): string | null {
  try {
    return pathname
      .replace(/^\/api\/?/, "")
      .replace(/\/+$/, "")
      .split("/")
      .map(decodeURIComponent)
      .join("/");
  } catch {
    return null;
  }
}

export async function dispatch(request: Request): Promise<Response> {
  const path = decodePath(new URL(request.url).pathname);
  const match = path === null ? null : matchRoute(path);
  if (!match) return Response.json({ error: "not_found" }, { status: 404 });

  const handler = match.route[request.method as HttpMethod];
  if (!handler) {
    return new Response(null, {
      status: 405,
      headers: { Allow: HTTP_METHODS.filter((m) => match.route[m]).join(", ") },
    });
  }
  return handler(request, match.params);
}
