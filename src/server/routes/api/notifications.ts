import { parseIds } from "@/lib/notifications/model";
import { authenticate } from "@/server/auth";
import { liveNotificationStore } from "@/server/notifications/live";
import { withSentry } from "@/server/sentry";

// The signed-in person's notification inbox. GET lists it (newest first,
// with the unread count); PATCH marks notifications read and DELETE removes
// them: `{ ids: [...] }` for some, no ids for all of them.

const invalid = () =>
  Response.json({ error: "Invalid request" }, { status: 400 });

export const GET = withSentry(
  "/api/notifications",
  async (request: Request) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    return Response.json(await liveNotificationStore.list(auth.userId));
  },
);

export const PATCH = withSentry(
  "/api/notifications",
  async (request: Request) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const ids = parseIds(await request.json().catch(() => null));
    if (ids === null) return invalid();
    await liveNotificationStore.markRead(auth.userId, new Date(), ids);
    return new Response(null, { status: 204 });
  },
);

export const DELETE = withSentry(
  "/api/notifications",
  async (request: Request) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const ids = parseIds(await request.json().catch(() => null));
    if (ids === null) return invalid();
    await liveNotificationStore.remove(auth.userId, ids);
    return new Response(null, { status: 204 });
  },
);
