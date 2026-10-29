import { authenticate } from "@/server/auth";
import { guidanceServiceDeps } from "@/server/guidance/live";
import { saveGuidanceAnswers } from "@/server/guidance/service";
import { respond } from "@/server/incidents/live";
import { withSentry } from "@/server/sentry";

// The person's answers to the plan's questions, kept beside the plan and
// used by the next refresh.

export const POST = withSentry(
  "/api/incidents/[id]/guidance/answers",
  async (request: Request, { id }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const body = await request.json().catch(() => null);
    return respond(
      await saveGuidanceAnswers(guidanceServiceDeps(), auth.userId, id, body),
    );
  },
);
