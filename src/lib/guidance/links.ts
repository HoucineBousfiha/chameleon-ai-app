import type { Place } from "@/lib/guidance/model";

// Map links for a place, built only from the provider's coordinates (and
// its own page when it has one). No React Native here, so they're tested.

type Platform = "ios" | "android" | string;

const validPoint = (p: Pick<Place, "latitude" | "longitude">) =>
  Number.isFinite(p.latitude) &&
  Number.isFinite(p.longitude) &&
  Math.abs(p.latitude) <= 90 &&
  Math.abs(p.longitude) <= 180;

const pointOf = (p: Pick<Place, "latitude" | "longitude">) =>
  `${p.latitude.toFixed(6)},${p.longitude.toFixed(6)}`;

/**
 * Directions in the device's maps app, ready to review: Apple Maps on
 * iOS, Google Maps (app or web) elsewhere. Nothing starts until the person
 * taps Go there.
 */
export function directionsUrlFor(
  place: Pick<Place, "latitude" | "longitude" | "name">,
  platform: Platform,
) {
  if (!validPoint(place)) return null;
  return platform === "ios"
    ? `https://maps.apple.com/?daddr=${pointOf(place)}&q=${encodeURIComponent(place.name)}`
    : `https://www.google.com/maps/dir/?api=1&destination=${pointOf(place)}`;
}

/** The place itself on a map: the provider's page when it has one. */
export function placeUrlFor(
  place: Pick<Place, "latitude" | "longitude" | "name" | "providerUrl">,
  platform: Platform,
) {
  if (place.providerUrl?.startsWith("https://")) return place.providerUrl;
  if (!validPoint(place)) return null;
  return platform === "ios"
    ? `https://maps.apple.com/?ll=${pointOf(place)}&q=${encodeURIComponent(place.name)}`
    : `https://www.google.com/maps/search/?api=1&query=${pointOf(place)}`;
}

/**
 * Only a number the server validated: E.164 from a places provider or an
 * official page, or a short service number found on an official page.
 */
export const callableNumber = (phone: string | null | undefined) =>
  !!phone && (/^\+[1-9]\d{6,14}$/.test(phone) || /^\d{2,6}$/.test(phone));
