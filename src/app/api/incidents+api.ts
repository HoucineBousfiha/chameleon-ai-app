import { authenticate } from "@/server/auth";
import { respond } from "@/server/incidents/live";
import { withSentry } from "@/server/sentry";
import { vaultDeps } from "@/server/vault/live";
import { listRestorable } from "@/server/vault/service";

// The signed-in person's incidents and their encrypted files, to restore
// them on another device (the keys that open them aren't here).

export const GET = withSentry("/api/incidents", async (request: Request) => {
  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  const response = respond(await listRestorable(vaultDeps(), auth.userId));
  response.headers.set("Cache-Control", "no-store");
  return response;
});
