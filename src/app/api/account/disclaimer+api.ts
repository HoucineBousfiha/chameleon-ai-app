import {
  parseDisclaimerAcceptance,
  recordDisclaimerAcceptance,
} from "@/server/account";
import { authenticate } from "@/server/auth";
import { withSentry } from "@/server/sentry";

// The disclaimer acceptance made on the device (before any account existed)
// copied to the account at sign-in, so it's on record with the person.

export const POST = withSentry("/api/account/disclaimer", async (request: Request) => {
  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  const acceptance = parseDisclaimerAcceptance(await request.json().catch(() => null));
  if (!acceptance) return Response.json({ error: "Invalid request" }, { status: 400 });
  // Not synced from Clerk yet (a few seconds after sign-up): sent again later.
  if (!(await recordDisclaimerAcceptance(auth.userId, acceptance))) {
    return Response.json({ error: "Unavailable" }, { status: 503 });
  }
  return new Response(null, { status: 204 });
});
