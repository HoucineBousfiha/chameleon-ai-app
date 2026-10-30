import { authenticate } from "@/server/auth";
import { respond } from "@/server/incidents/live";
import { withSentry } from "@/server/sentry";
import { vaultDeps } from "@/server/vault/live";
import { deleteBackup, getBackup, putBackup } from "@/server/vault/service";

// The signed-in person's keyring backup, sealed on their device with their
// recovery passphrase. The server stores it as it is and can't open it.

export const GET = withSentry("/api/vault/backup", async (request: Request) => {
  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  const response = respond(await getBackup(vaultDeps(), auth.userId));
  response.headers.set("Cache-Control", "no-store");
  return response;
});

export const PUT = withSentry("/api/vault/backup", async (request: Request) => {
  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  // The calling device, so its own change isn't announced back to it.
  const fromToken = request.headers.get("x-push-token");
  return respond(await putBackup(vaultDeps(), auth.userId, body, fromToken));
});

export const DELETE = withSentry(
  "/api/vault/backup",
  async (request: Request) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    return respond(await deleteBackup(vaultDeps(), auth.userId));
  },
);
