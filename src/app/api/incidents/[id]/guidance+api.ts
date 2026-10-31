import { authenticate } from "@/server/auth";
import { guidanceServiceDeps } from "@/server/guidance/live";
import { getGuidanceView, requestGuidance } from "@/server/guidance/service";
import { respond } from "@/server/incidents/live";
import { LIMITS, rateLimited } from "@/server/rate-limit";
import { withSentry } from "@/server/sentry";

// An incident's guidance plan (Step 6), for its owner only.
// GET: the latest plan, its progress and documents (the app polls it while
// a plan is being prepared). POST: build or refresh the plan; `country`
// when the person says where it happened.

export const GET = withSentry(
  "/api/incidents/[id]/guidance",
  async (request: Request, { id }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const response = respond(
      await getGuidanceView(guidanceServiceDeps(), auth.userId, id),
    );
    response.headers.set("Cache-Control", "no-store");
    return response;
  },
);

export const POST = withSentry(
  "/api/incidents/[id]/guidance",
  async (request: Request, { id }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const limited = await rateLimited(LIMITS.guidance, auth.userId);
    if (limited) return limited;
    const body = await request.json().catch(() => null);
    return respond(
      await requestGuidance(guidanceServiceDeps(), auth.userId, id, body),
    );
  },
);
