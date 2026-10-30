import { authenticate } from "@/server/auth";
import { drizzleStore } from "@/server/incidents/drizzle-store";
import { respond } from "@/server/incidents/live";
import { registerPushToken, unregisterPushToken } from "@/server/push/service";
import { withSentry } from "@/server/sentry";

// This device's push token, for the signed-in person. POST registers it
// (with the app language, so notifications read in it); DELETE removes it
// (sign-out, or notifications turned off).

export const POST = withSentry("/api/push/tokens", async (request: Request) => {
  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  return respond(await registerPushToken({ store: drizzleStore }, auth.userId, body));
});

export const DELETE = withSentry("/api/push/tokens", async (request: Request) => {
  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  const body = await request.json().catch(() => null);
  return respond(await unregisterPushToken({ store: drizzleStore }, auth.userId, body));
});
