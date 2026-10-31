import { parseAppEvent } from "@/lib/events/catalog";
import { inngest } from "@/server/inngest/client";
import { clientIp, LIMITS, rateLimited } from "@/server/rate-limit";
import { withSentry } from "@/server/sentry";

// The app's only way into Inngest: it can't hold the event key. Takes a small
// batch of app events, drops anything not in the catalog, forwards the rest.
// Public and unauthenticated (events are anonymous), so limited per connection.

const MAX_BATCH = 20;

export const POST = withSentry("/api/events", async (request: Request) => {
  const limited = await rateLimited(LIMITS.events, clientIp(request.headers));
  if (limited) return limited;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const items = (body as { events?: unknown })?.events;
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_BATCH) {
    return Response.json({ error: "Expected 1–20 events" }, { status: 400 });
  }

  const events = items.map(parseAppEvent);
  const valid = events.filter((e) => e !== null);
  if (valid.length > 0) {
    // The client id becomes Inngest's event id, so a retried batch is deduplicated.
    await inngest.send(valid.map(({ id, name, data }) => ({ id, name, data })));
  }

  return Response.json({
    accepted: valid.length,
    rejected: events.length - valid.length,
  });
});
