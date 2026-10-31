import { authenticate } from "@/server/auth";
import { drizzleStore } from "@/server/incidents/drizzle-store";
import { withSentry } from "@/server/sentry";

// Where each of the person's incidents stands on the server (analysing,
// report ready, couldn't finish), for the list's status filters. Ids and
// statuses only.

export const GET = withSentry(
  "/api/incidents/statuses",
  async (request: Request) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const incidents = await drizzleStore.listIncidents(auth.userId);
    return Response.json(
      { statuses: Object.fromEntries(incidents.map((i) => [i.id, i.status])) },
      { headers: { "Cache-Control": "no-store" } },
    );
  },
);
