import { authenticate } from "@/server/auth";
import { respond, serviceDeps } from "@/server/incidents/live";
import {
  getAnalysisView,
  requestIncidentDeletion,
} from "@/server/incidents/service";
import { withSentry } from "@/server/sentry";

// One incident's server side, for its owner only (anyone else gets 404).
// GET: processing status and the latest report (the app polls it).
// DELETE: removes the server copy (rows, evidence files, Gemini files).

export const GET = withSentry(
  "/api/incidents/[id]",
  async (request: Request, { id }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const response = respond(
      await getAnalysisView(serviceDeps(), auth.userId, id),
    );
    response.headers.set("Cache-Control", "no-store");
    return response;
  },
);

export const DELETE = withSentry(
  "/api/incidents/[id]",
  async (request: Request, { id }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    return respond(
      await requestIncidentDeletion(serviceDeps(), auth.userId, id),
    );
  },
);
