import { authenticate } from "@/server/auth";
import { guidanceServiceDeps } from "@/server/guidance/live";
import {
  getDocument,
  requestDocument,
  saveDocumentEdits,
} from "@/server/guidance/service";
import { respond } from "@/server/incidents/live";
import { LIMITS, rateLimited } from "@/server/rate-limit";
import { withSentry } from "@/server/sentry";

// One prepared document (Step 7) for its owner: GET reads it, POST
// prepares it (again), PUT saves the person's edits and review. The server
// never sends it anywhere.

export const GET = withSentry(
  "/api/incidents/[id]/documents/[kind]",
  async (request: Request, { id, kind }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const response = respond(
      await getDocument(guidanceServiceDeps(), auth.userId, id, kind),
    );
    response.headers.set("Cache-Control", "no-store");
    return response;
  },
);

export const POST = withSentry(
  "/api/incidents/[id]/documents/[kind]",
  async (request: Request, { id, kind }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const limited = await rateLimited(LIMITS.documents, auth.userId);
    if (limited) return limited;
    const body = await request.json().catch(() => null);
    return respond(
      await requestDocument(guidanceServiceDeps(), auth.userId, id, kind, body),
    );
  },
);

export const PUT = withSentry(
  "/api/incidents/[id]/documents/[kind]",
  async (request: Request, { id, kind }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const body = await request.json().catch(() => null);
    return respond(
      await saveDocumentEdits(guidanceServiceDeps(), auth.userId, id, kind, body),
    );
  },
);
