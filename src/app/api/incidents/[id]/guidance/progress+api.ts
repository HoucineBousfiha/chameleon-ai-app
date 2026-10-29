import { authenticate } from "@/server/auth";
import { guidanceServiceDeps } from "@/server/guidance/live";
import { setActionProgress } from "@/server/guidance/service";
import { respond } from "@/server/incidents/live";
import { withSentry } from "@/server/sentry";

// Where one action stands, as the person marks it (started, done outside
// the app, not relevant, or undone). Every change is kept in its history.

export const POST = withSentry(
  "/api/incidents/[id]/guidance/progress",
  async (request: Request, { id }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const body = await request.json().catch(() => null);
    return respond(
      await setActionProgress(guidanceServiceDeps(), auth.userId, id, body),
    );
  },
);
