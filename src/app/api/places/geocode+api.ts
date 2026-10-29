import { authenticate } from "@/server/auth";
import { guidanceServiceDeps } from "@/server/guidance/live";
import { geocodePlace } from "@/server/guidance/service";
import { respond } from "@/server/incidents/live";
import { withSentry } from "@/server/sentry";

// A typed city or address → places to search around (manual location,
// when the person doesn't share theirs).

export const POST = withSentry(
  "/api/places/geocode",
  async (request: Request) => {
    const auth = await authenticate(request);
    if (!auth.ok) return auth.response;
    const body = await request.json().catch(() => null);
    return respond(await geocodePlace(guidanceServiceDeps(), body));
  },
);
