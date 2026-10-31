// Which country the person is in right now. Shared by the app (instant local
// guess, before any network) and the server (adds the IP country, decides,
// stores). No React Native imports here.
//
// Signals, most trusted first. The person's own choice (Settings → Region)
// wins over everything; the rest are about where the phone physically is,
// except the last one, which is a preference:
// - manual: the country picked in Settings when detection was wrong.
// - gps: country of the last known position. Only when location access was
//   already granted (for incidents); never asked for this.
// - timeZone: set automatically by the mobile network on almost every phone.
// - ip: country of the connection (server only; a VPN can move it).
// - locale: the phone's region setting, e.g. fr-MA. A preference, not a place.

import type { EmergencyNumber } from "@/lib/emergency";
import { COUNTRY_CODES, countryForTimeZone } from "@/lib/region/time-zones";

export const REGION_SOURCES = ["manual", "gps", "timeZone", "ip", "locale"] as const;
export type RegionSource = (typeof REGION_SOURCES)[number];

/** What the phone sends. Country codes only: never coordinates. */
export type RegionHints = {
  /** Picked by the person; absent or null: detect. */
  manual?: string | null;
  gps: string | null;
  timeZone: string | null;
  locale: string | null;
};

export type Region = { country: string; source: RegionSource };

/** An ISO 3166-1 alpha-2 code we know, upper-cased; anything else is null. */
export function normalizeCountry(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toUpperCase();
  return COUNTRY_CODES.has(code) ? code : null;
}

/**
 * Territories whose emergency services (and phone networks) are another
 * country's. Africa/El_Aaiun is filed under EH in the IANA data; in practice
 * it's served by Moroccan numbers (19 / 15 / 177).
 */
const SERVED_BY: Readonly<Record<string, string>> = { EH: "MA" };

export function resolveRegion(
  hints: RegionHints & { ip?: string | null },
): Region | null {
  const candidates: [RegionSource, string | null][] = [
    ["manual", normalizeCountry(hints.manual)],
    ["gps", normalizeCountry(hints.gps)],
    ["timeZone", hints.timeZone ? countryForTimeZone(hints.timeZone) : null],
    ["ip", normalizeCountry(hints.ip)],
    ["locale", normalizeCountry(hints.locale)],
  ];
  for (const [source, country] of candidates) {
    if (country) return { country: SERVED_BY[country] ?? country, source };
  }
  return null;
}

/** POST /api/region request body. */
export type RegionRequest = { installId: string; hints: RegionHints };

/** POST /api/region response. */
export type RegionResponse = {
  region: Region | null;
  /** Numbers for `region.country`, or null while they're being researched. */
  numbers: EmergencyNumber[] | null;
  /** True when numbers are on their way: ask again in a moment. */
  pending: boolean;
};
