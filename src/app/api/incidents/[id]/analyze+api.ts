import { authenticate } from "@/server/auth";
import { respond, serviceDeps } from "@/server/incidents/live";
import { startAnalysis } from "@/server/incidents/service";
import { LIMITS, rateLimited } from "@/server/rate-limit";
import { withSentry } from "@/server/sentry";

// Step 3 of 3: queue the analysis once every file is stored and checked.
// The body carries each file's data key for this run only: sealed and
// bound to the run, deleted when it ends. Asking again while one is queued
// or processing changes nothing; asking after a report is ready starts an
// updated report (next version).

export const POST = withSentry(
  "/api/incidents/[id]/analyze",
  async (request: Request, { id }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const limited = await rateLimited(LIMITS.analysis, auth.userId);
    if (limited) return limited;
    const body = await request.json().catch(() => null);
    const response = respond(
      await startAnalysis(serviceDeps(), auth.userId, id, body),
    );
    response.headers.set("Cache-Control", "no-store");
    return response;
  },
);
