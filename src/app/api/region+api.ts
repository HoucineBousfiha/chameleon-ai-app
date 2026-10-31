import { REVIEWED_EMERGENCY_NUMBERS } from "@/lib/emergency";
import {
  normalizeCountry,
  resolveRegion,
  type RegionHints,
  type RegionResponse,
} from "@/lib/region/resolve";
import { inngest } from "@/server/inngest/client";
import {
  emergencyNumbersRequested,
  installRegionDetected,
} from "@/server/inngest/region-events";
import {
  getStoredNumbers,
  needsResearch,
  usableNumbers,
  utcDay,
} from "@/server/region/emergency-numbers";
import { clientIp, LIMITS, rateLimited } from "@/server/rate-limit";
import { Sentry, withSentry } from "@/server/sentry";

// Where is this phone, and which emergency numbers apply there?
// The app calls this in the background at launch; it never waits on it (it
// shows what it already has). Answers in one database read: researching a
// new country happens in Inngest, and the app asks again shortly after.
// Public like /api/events: only valid ISO country codes get through, so the
// research it can trigger is bounded (one per country per day at most).

const ID_PATTERN = /^[0-9a-f-]{36}$/i;
const TIME_ZONE_PATTERN = /^[A-Za-z0-9_+\-/]{1,64}$/;

// Country of the connection, from whichever host or CDN is in front.
const IP_COUNTRY_HEADERS = [
  "eas-ip-country", // EAS Hosting
  "cf-ipcountry", // Cloudflare
  "x-vercel-ip-country", // Vercel
  "cloudfront-viewer-country", // AWS CloudFront
];

function ipCountry(headers: Headers): string | null {
  for (const name of IP_COUNTRY_HEADERS) {
    const country = normalizeCountry(headers.get(name));
    if (country) return country;
  }
  return null;
}

function parseBody(
  body: unknown,
): { installId: string; hints: RegionHints } | null {
  if (typeof body !== "object" || body === null) return null;
  const { installId, hints } = body as Record<string, unknown>;
  if (typeof installId !== "string" || !ID_PATTERN.test(installId)) return null;
  if (typeof hints !== "object" || hints === null) return null;
  const { manual, gps, timeZone, locale } = hints as Record<string, unknown>;
  return {
    installId,
    hints: {
      manual: normalizeCountry(manual),
      gps: normalizeCountry(gps),
      timeZone:
        typeof timeZone === "string" && TIME_ZONE_PATTERN.test(timeZone)
          ? timeZone
          : null,
      locale: normalizeCountry(locale),
    },
  };
}

export const POST = withSentry("/api/region", async (request: Request) => {
  const limited = await rateLimited(LIMITS.region, clientIp(request.headers));
  if (limited) return limited;
  let input;
  try {
    input = parseBody(await request.json());
  } catch {
    input = null;
  }
  if (!input) {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  const ip = ipCountry(request.headers);
  const region = resolveRegion({ ...input.hints, ip });
  if (!region) {
    const answer: RegionResponse = {
      region: null,
      numbers: null,
      pending: false,
    };
    return Response.json(answer);
  }

  const { country } = region;
  const day = utcDay();
  const events: Parameters<typeof inngest.send>[0] = [
    {
      // One record per install, country and day.
      id: `region-${input.installId}-${country}-${day}`,
      name: installRegionDetected.name,
      data: {
        installId: input.installId,
        country,
        source: region.source,
        ipCountry: ip,
        detectedAt: new Date().toISOString(),
      },
    },
  ];

  let numbers = REVIEWED_EMERGENCY_NUMBERS[country]
    ? [...REVIEWED_EMERGENCY_NUMBERS[country]]
    : null;
  let pending = false;

  if (!numbers) {
    let row;
    try {
      row = await getStoredNumbers(country);
    } catch (error) {
      // Database unreachable: answer without numbers, the app keeps its own.
      Sentry.captureException(error, { tags: { route: "region" } });
    }
    numbers = usableNumbers(row);
    if (needsResearch(row)) {
      // Stale numbers are still returned while the refresh runs.
      pending = numbers === null;
      events.push({
        // At most one research request per country per day.
        id: `emergency-numbers-${country}-${day}`,
        name: emergencyNumbersRequested.name,
        data: { country, day },
      });
    }
  }

  try {
    await inngest.send(events);
  } catch (error) {
    // Inngest unreachable: the answer is still right; the next launch retries.
    Sentry.captureException(error, { tags: { route: "region" } });
  }

  const answer: RegionResponse = { region, numbers, pending };
  return Response.json(answer);
});
