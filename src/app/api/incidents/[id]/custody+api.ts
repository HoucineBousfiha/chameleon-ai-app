import { authenticate } from "@/server/auth";
import { respond } from "@/server/incidents/live";
import { withSentry } from "@/server/sentry";
import { vaultDeps } from "@/server/vault/live";
import { getCustody } from "@/server/vault/service";

// The server's chain of custody for one incident, for its owner: what
// happened to each stored file, each entry chained to the one before.

export const GET = withSentry(
  "/api/incidents/[id]/custody",
  async (request: Request, { id }: Record<string, string>) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const response = respond(await getCustody(vaultDeps(), auth.userId, id));
    response.headers.set("Cache-Control", "no-store");
    return response;
  },
);
