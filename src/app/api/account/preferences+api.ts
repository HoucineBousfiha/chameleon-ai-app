import { readyEmailsEnabled, setReadyEmails } from "@/server/account";
import { authenticate } from "@/server/auth";
import { withSentry } from "@/server/sentry";

// The signed-in person's account preferences. For now one: "report ready"
// emails when notifications can't reach a device (Settings → Notifications).

export const GET = withSentry("/api/account/preferences", async (request: Request) => {
  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  return Response.json({ readyEmails: await readyEmailsEnabled(auth.userId) });
});

export const PUT = withSentry("/api/account/preferences", async (request: Request) => {
  const auth = await authenticate(request);
  if (!auth.ok) return auth.response;
  const body = (await request.json().catch(() => null)) as { readyEmails?: unknown } | null;
  if (typeof body?.readyEmails !== "boolean") {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }
  // Not synced from Clerk yet (a few seconds after sign-up): try again later.
  if (!(await setReadyEmails(auth.userId, body.readyEmails))) {
    return Response.json({ error: "Unavailable" }, { status: 503 });
  }
  return Response.json({ readyEmails: body.readyEmails });
});
