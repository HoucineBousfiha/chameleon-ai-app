import { parsePersonalizeRequest } from "@/lib/onboarding/model";
import { writePersonalization } from "@/server/onboarding/personalize";
import { clientIp, LIMITS, rateLimited } from "@/server/rate-limit";
import { Sentry, withSentry } from "@/server/sentry";

// The first-launch journey's personal text. Public, since nobody has an
// account yet: it takes only fixed answers (no free text gets through), is
// limited per connection, and has an hourly ceiling across everyone, which
// bounds what it can cost. Any failure answers 503 and the app shows its own
// translated version, so the journey never waits on this.

export const POST = withSentry("/api/onboarding/personalize", async (request: Request) => {
  const limited =
    (await rateLimited(LIMITS.onboardingAi, clientIp(request.headers))) ??
    (await rateLimited(LIMITS.onboardingAiAll, "all"));
  if (limited) return limited;

  const parsed = parsePersonalizeRequest(await request.json().catch(() => null));
  if (!parsed) return Response.json({ error: "Invalid answers" }, { status: 400 });

  try {
    const personalized = await writePersonalization(parsed);
    if (personalized) {
      return Response.json(personalized, { headers: { "Cache-Control": "no-store" } });
    }
  } catch (error) {
    Sentry.captureException(error, { tags: { feature: "onboarding-personalize" } });
  }
  return Response.json({ error: "Unavailable" }, { status: 503 });
});
