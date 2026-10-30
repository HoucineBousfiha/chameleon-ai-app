import type {
  GeocodeResult,
  Place,
  PlaceCategory,
  PlaceHours,
} from "@/lib/guidance/model";
import {
  cleanPhone,
  cleanWebsite,
  distanceM,
  validCoordinate,
  type PlacesProvider,
} from "@/server/places/provider";

// Google Places API (New), used when GOOGLE_PLACES_API_KEY is set (server
// only: the key never ships in the app). Field masks ask for what a card
// shows and nothing else. "Open now" is Google's own current status; it is
// shown as the provider's, never as verified.

const TIMEOUT_MS = 15_000;
const BASE = "https://places.googleapis.com/v1";

const TYPES: Record<PlaceCategory, string[]> = {
  hospital: ["hospital"],
  pharmacy: ["pharmacy"],
  police: ["police"],
  courthouse: ["courthouse"],
  local_authority: ["city_hall", "local_government_office"],
  insurance_office: ["insurance_agency"],
  consulate: ["embassy"],
  lawyer: ["lawyer"],
  bank: ["bank"],
};

const FIELDS = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.internationalPhoneNumber",
  "places.websiteUri",
  "places.businessStatus",
  "places.currentOpeningHours.openNow",
  "places.regularOpeningHours.weekdayDescriptions",
  "places.googleMapsUri",
].join(",");

type GooglePlace = {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  internationalPhoneNumber?: string;
  websiteUri?: string;
  businessStatus?: string;
  currentOpeningHours?: { openNow?: boolean };
  regularOpeningHours?: { weekdayDescriptions?: string[] };
  googleMapsUri?: string;
};

export function fromGoogle(
  p: GooglePlace,
  category: PlaceCategory,
  origin: { latitude: number; longitude: number },
  country: string | null,
  now: Date,
): Place | null {
  const lat = p.location?.latitude;
  const lng = p.location?.longitude;
  const label = p.displayName?.text;
  if (!p.id || !label || !validCoordinate(lat, lng)) return null;
  if (p.businessStatus === "CLOSED_PERMANENTLY") return null;
  const lines = (p.regularOpeningHours?.weekdayDescriptions ?? []).slice(0, 7);
  const open = p.currentOpeningHours?.openNow;
  const hours: PlaceHours =
    typeof open === "boolean"
      ? { kind: open ? "open_now" : "closed_now", lines }
      : lines.length
        ? { kind: "listed", lines }
        : { kind: "unknown" };
  const point = { latitude: lat as number, longitude: lng as number };
  return {
    id: `google:${p.id}`,
    provider: "google",
    name: label.slice(0, 160),
    address: p.formattedAddress?.slice(0, 200) ?? null,
    category,
    ...point,
    distanceM: distanceM(origin, point),
    phone: cleanPhone(p.internationalPhoneNumber, country),
    website: cleanWebsite(p.websiteUri),
    hours,
    emergency: false,
    providerUrl: p.googleMapsUri?.startsWith("https://") ? p.googleMapsUri : null,
    retrievedAt: now.toISOString(),
  };
}

export function googleProvider(apiKey: string): PlacesProvider {
  return {
    name: "google",
    attribution: "Google Maps",

    async search(request) {
      const response = await fetch(`${BASE}/places:searchNearby`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask": FIELDS,
        },
        body: JSON.stringify({
          includedTypes: TYPES[request.category],
          maxResultCount: 15,
          rankPreference: "DISTANCE",
          languageCode: request.language === "ary" ? "ar" : request.language,
          locationRestriction: {
            circle: {
              center: {
                latitude: request.latitude,
                longitude: request.longitude,
              },
              radius: request.radiusM,
            },
          },
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Google Places ${response.status}`);
      const body = (await response.json()) as { places?: GooglePlace[] };
      const now = new Date();
      return (body.places ?? [])
        .map((p) => fromGoogle(p, request.category, request, request.country, now))
        .filter((p): p is Place => p !== null);
    },

    async geocode(query, language, country) {
      const response = await fetch(`${BASE}/places:searchText`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Goog-Api-Key": apiKey,
          "X-Goog-FieldMask":
            "places.formattedAddress,places.location,places.addressComponents",
        },
        body: JSON.stringify({
          textQuery: query,
          languageCode: language === "ary" ? "ar" : language,
          pageSize: 5,
          ...(country ? { regionCode: country } : {}),
        }),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) throw new Error(`Google geocode ${response.status}`);
      const body = (await response.json()) as {
        places?: {
          formattedAddress?: string;
          location?: { latitude?: number; longitude?: number };
          addressComponents?: { shortText?: string; types?: string[] }[];
        }[];
      };
      return (body.places ?? [])
        .map((p): GeocodeResult | null => {
          const lat = p.location?.latitude;
          const lng = p.location?.longitude;
          if (!p.formattedAddress || !validCoordinate(lat, lng)) return null;
          return {
            label: p.formattedAddress,
            latitude: lat as number,
            longitude: lng as number,
            country:
              p.addressComponents
                ?.find((c) => c.types?.includes("country"))
                ?.shortText?.toUpperCase() ?? null,
          };
        })
        .filter((r): r is GeocodeResult => r !== null);
    },
  };
}
