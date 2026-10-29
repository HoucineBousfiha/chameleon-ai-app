import { authenticate } from "@/server/auth";
import { respond, serviceDeps } from "@/server/incidents/live";
import { saveAnswers } from "@/server/incidents/service";
import { withSentry } from "@/server/sentry";

// The person's answers to the report's follow-up questions, kept beside
// the report (never inside it) and used by the next update.

export const POST = withSentry(
  "/api/incidents/[id]/answers",
  async (request: Request, { id }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid JSON" }, { status: 400 });
    }
    return respond(await saveAnswers(serviceDeps(), auth.userId, id, body));
  },
);
