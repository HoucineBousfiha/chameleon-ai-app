import { parsePhoneNumberFromString, type CountryCode } from "libphonenumber-js";

import type {
  GeocodeResult,
  Place,
  PlaceCategory,
  PlacesResponse,
} from "@/lib/guidance/model";
import { safeUrl } from "@/server/guidance/verify";
import type { RoutingProvider } from "@/server/places/routing";

// Nearby help, from a real places provider. Nothing here comes from an AI:
// names, addresses, phone numbers, hours and coordinates are the
// provider's, kept only when well formed. Searches are made for the
// person when they ask, from a point they chose; the point is never stored
// or logged and nothing about the incident is sent.
//
// Providers: Google Places (New) when GOOGLE_PLACES_API_KEY is set, else
// OpenStreetMap (Overpass for places, Nominatim for addresses), which needs
// no key and covers Morocco well for police, hospitals and offices.

export type SearchRequest = {
  category: PlaceCategory;
  latitude: number;
  longitude: number;
  radiusM: number;
  language: string;
  /** For reading local phone numbers (ISO alpha-2), when known. */
  country: string | null;
};

export interface PlacesProvider {
  readonly name: "google" | "osm";
  readonly attribution: string;
  search(request: SearchRequest): Promise<Place[]>;
  /** `country` ranks that country's matches first (the incident's). */
  geocode(query: string, language: string, country: string | null): Promise<GeocodeResult[]>;
}

/** Metres between two points (haversine). */
export function distanceM(
  a: { latitude: number; longitude: number },
  b: { latitude: number; longitude: number },
) {
  const r = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) *
      Math.cos(toRad(b.latitude)) *
      Math.sin(dLng / 2) ** 2;
  return Math.round(2 * r * Math.asin(Math.sqrt(h)));
}

/** A callable number in E.164, or null. Never "fixed up" beyond parsing. */
export function cleanPhone(raw: unknown, country: string | null): string | null {
  if (typeof raw !== "string") return null;
  // OSM lists alternatives as "a; b": the first one.
  const first = raw.split(/[;,/]/)[0]?.trim();
  if (!first) return null;
  const parsed = parsePhoneNumberFromString(
    first,
    (country ?? undefined) as CountryCode | undefined,
  );
  return parsed?.isValid() ? parsed.number : null;
}

/** An http(s) website, or null. */
export function cleanWebsite(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = /^https?:\/\//i.test(raw.trim()) ? raw.trim() : `https://${raw.trim()}`;
  const url = safeUrl(value.replace(/^http:/i, "https:"));
  return url ? url.toString() : null;
}

export const validCoordinate = (lat: unknown, lng: unknown) =>
  typeof lat === "number" &&
  typeof lng === "number" &&
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180;

/**
 * Relevant first, then close: permanently closed places are dropped, the
 * category must match (the provider's own type), and places with a way to
 * reach them (phone, website) rank a little higher than bare pins at a
 * similar distance. Distance alone never decides.
 */
export function rankPlaces(places: Place[], limit = 6): Place[] {
  const score = (p: Place) =>
    p.distanceM *
    (1 - (p.phone ? 0.15 : 0) - (p.website ? 0.05 : 0) - (p.emergency ? 0.1 : 0));
  const seen = new Set<string>();
  return [...places]
    .filter((p) => {
      const key = `${p.name.toLowerCase()}|${Math.round(p.latitude * 1000)}|${Math.round(p.longitude * 1000)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => score(a) - score(b))
    .slice(0, limit);
}

export type PlacesResult = PlacesResponse;

export async function searchPlaces(
  provider: PlacesProvider,
  request: SearchRequest,
  routing: RoutingProvider | null = null,
): Promise<PlacesResult> {
  const places = rankPlaces(await provider.search(request));
  if (routing && places.length > 0) {
    try {
      const seconds = await routing.drivingSeconds(request, places);
      places.forEach((p, i) => {
        p.drivingS = seconds[i] ?? null;
      });
    } catch {
      // No routing answer: distances only, nothing estimated.
    }
  }
  return {
    places,
    provider: provider.name,
    attribution: provider.attribution,
    radiusM: request.radiusM,
  };
}
