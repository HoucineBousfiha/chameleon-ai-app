import { authenticate } from "@/server/auth";
import { respond } from "@/server/incidents/live";
import { withSentry } from "@/server/sentry";
import { vaultDeps } from "@/server/vault/live";
import { evidenceDownload } from "@/server/vault/service";

// A short-lived link to one stored file, for its owner: the encrypted
// copy, which only their keys can open (restore on a new device).

export const GET = withSentry(
  "/api/incidents/[id]/evidence/[evidenceId]",
  async (request: Request, { id, evidenceId }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const response = respond(
      await evidenceDownload(vaultDeps(), auth.userId, id, evidenceId),
    );
    response.headers.set("Cache-Control", "no-store");
    return response;
  },
);
