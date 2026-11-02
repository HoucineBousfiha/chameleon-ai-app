import { authenticate } from "@/server/auth";
import { guidanceServiceDeps } from "@/server/guidance/live";
import { nearbyPlaces } from "@/server/guidance/service";
import { respond } from "@/server/incidents/live";
import { LIMITS, rateLimited } from "@/server/rate-limit";
import { withSentry } from "@/server/sentry";

// Places that can help with an action, near a point the person chose.
// The point is rounded, sent to the places provider, and not kept.

export const POST = withSentry(
  "/api/places/nearby",
  async (request: Request) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const limited = await rateLimited(LIMITS.places, auth.userId);
    if (limited) return limited;
    const body = await request.json().catch(() => null);
    const response = respond(
      await nearbyPlaces(guidanceServiceDeps(), auth.userId, body),
    );
    response.headers.set("Cache-Control", "no-store");
    return response;
  },
);
