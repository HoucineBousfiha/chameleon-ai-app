// Travel time by car from the search point to each nearby place, so the
// person sees "about 6 min by car" next to the straight-line distance. Like
// the places themselves, it comes from a real provider, never estimated:
// with no routing provider, or when it's slow or fails, there's simply no
// time shown. The point is sent only for this request and not kept.
//
// Providers: OSRM (OpenStreetMap routing; OSRM_URL, a self-hosted server
// in production) or Google Routes (GOOGLE_PLACES_API_KEY with the Routes
// API enabled).

export type Point = { latitude: number; longitude: number };

export interface RoutingProvider {
  /** Seconds by car from `origin` to each destination, null when unknown. */
  drivingSeconds(origin: Point, destinations: Point[]): Promise<(number | null)[]>;
}

const TIMEOUT_MS = 4000;
/** Times beyond this aren't useful for "nearby" (and hint at a bad route). */
const MAX_SECONDS = 3 * 60 * 60;

const clean = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= MAX_SECONDS
    ? Math.round(value)
    : null;

/** OSRM's table service: one request for every destination. */
export function osrmRouting(baseUrl: string): RoutingProvider {
  const base = baseUrl.replace(/\/+$/, "");
  return {
    async drivingSeconds(origin, destinations) {
      if (destinations.length === 0) return [];
      const points = [origin, ...destinations]
        .map((p) => `${p.longitude.toFixed(5)},${p.latitude.toFixed(5)}`)
        .join(";");
      const response = await fetch(
        `${base}/table/v1/driving/${points}?sources=0&annotations=duration`,
        {
          headers: { "User-Agent": "ChameleonAI/1.0 (nearby help)" },
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      if (!response.ok) throw new Error(`OSRM ${response.status}`);
      const body = (await response.json()) as { code?: string; durations?: unknown[][] };
      const row = body.code === "Ok" ? body.durations?.[0] : null;
      if (!Array.isArray(row)) throw new Error("OSRM answer");
      // The first column is the origin itself.
      return destinations.map((_, i) => clean(row[i + 1]));
    },
  };
}

/** Google Routes' route matrix (driving, without live traffic). */
export function googleRouting(key: string): RoutingProvider {
  return {
    async drivingSeconds(origin, destinations) {
      if (destinations.length === 0) return [];
      const waypoint = (p: Point) => ({
        waypoint: { location: { latLng: { latitude: p.latitude, longitude: p.longitude } } },
      });
      const response = await fetch(
        "https://routes.googleapis.com/distanceMatrix/v2:computeRouteMatrix",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Goog-Api-Key": key,
            "X-Goog-FieldMask": "destinationIndex,duration,condition",
          },
          body: JSON.stringify({
            origins: [waypoint(origin)],
            destinations: destinations.map(waypoint),
            travelMode: "DRIVE",
            routingPreference: "TRAFFIC_UNAWARE",
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        },
      );
      if (!response.ok) throw new Error(`Routes ${response.status}`);
      const rows = (await response.json()) as {
        destinationIndex?: number;
        duration?: string;
        condition?: string;
      }[];
      const out: (number | null)[] = destinations.map(() => null);
      for (const row of Array.isArray(rows) ? rows : []) {
        const i = row.destinationIndex;
        if (typeof i !== "number" || i < 0 || i >= out.length) continue;
        if (row.condition !== "ROUTE_EXISTS" || typeof row.duration !== "string") continue;
        out[i] = clean(Number.parseFloat(row.duration));
      }
      return out;
    },
  };
}

/** The configured provider, or null (then no travel times are shown). */
export function routingProvider(): RoutingProvider | null {
  const osrm = process.env.OSRM_URL?.trim();
  if (osrm) return osrmRouting(osrm);
  const key = process.env.GOOGLE_PLACES_API_KEY?.trim();
  return key ? googleRouting(key) : null;
}
