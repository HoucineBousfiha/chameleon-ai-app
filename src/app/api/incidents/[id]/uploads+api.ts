import { authenticate } from "@/server/auth";
import { respond, serviceDeps } from "@/server/incidents/live";
import { confirmUpload } from "@/server/incidents/service";
import { withSentry } from "@/server/sentry";

// Step 2 of 3: the phone uploaded one file straight to ImageKit; the server
// checks the stored file (path, privacy, size) before it can be analysed.

export const POST = withSentry(
  "/api/incidents/[id]/uploads",
  async (request: Request, { id }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json({ error: "Invalid JSON" }, { status: 400 });
    }
    return respond(await confirmUpload(serviceDeps(), auth.userId, id, body));
  },
);
