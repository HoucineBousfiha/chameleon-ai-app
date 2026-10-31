import {
  resolveRegion,
  type RegionHints,
  type RegionSource,
} from "@/lib/region/resolve";
import type { IncidentRegion } from "@/lib/reports/model";

// The incident's country, decided on the server with the same rules as the
// emergency strip (src/lib/region/resolve.ts) plus the connection's country.
// Frozen on the incident at first submission. Only signals about where the
// phone physically is count as resolved: the connection can be a VPN, and
// the region setting is a preference, so those stay uncertain. Never a
// default country.

// The person's own choice counts as a known place, like the phone's position.
const PLACE_SOURCES: readonly RegionSource[] = ["manual", "gps", "timeZone"];

export function incidentRegion(
  hints: RegionHints,
  ipCountry: string | null,
): IncidentRegion {
  const region = resolveRegion({ ...hints, ip: ipCountry });
  if (!region) return { country: null, source: null, status: "unknown" };
  return {
    country: region.country,
    source: region.source,
    status: PLACE_SOURCES.includes(region.source) ? "resolved" : "uncertain",
  };
}

/** Country of the connection, from whichever host or CDN is in front. */
export function ipCountryHeader(headers: Headers): string | null {
  for (const name of [
    "eas-ip-country",
    "cf-ipcountry",
    "x-vercel-ip-country",
    "cloudfront-viewer-country",
  ]) {
    const value = headers.get(name);
    if (value) return value;
  }
  return null;
}
