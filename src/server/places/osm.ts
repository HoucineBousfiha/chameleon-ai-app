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

// OpenStreetMap: Overpass for places, Nominatim for typed addresses. Public
// instances ask for an identifying User-Agent and light use: one search per
// tap. Public Overpass servers are often at capacity, so each is given a
// few seconds, then Nominatim's category search (same OSM data, fewer
// results) answers instead. OVERPASS_URL / NOMINATIM_URL point elsewhere (a
// paid or self-hosted instance) without code changes.

const TIMEOUT_MS = 20_000;
const OVERPASS_TIMEOUT_MS = 7_000;
const USER_AGENT = "ChameleonAI/1.0 (incident guidance; nearby help)";

const overpassUrls = () =>
  process.env.OVERPASS_URL?.trim()
    ? [process.env.OVERPASS_URL.trim()]
    : [
        "https://overpass-api.de/api/interpreter",
        "https://overpass.private.coffee/api/interpreter",
      ];
const nominatimUrl = () =>
  process.env.NOMINATIM_URL?.trim() || "https://nominatim.openstreetmap.org";

/** OSM tags that make a place what the category means. */
const FILTERS: Record<PlaceCategory, string[]> = {
  hospital: ['["amenity"="hospital"]', '["healthcare"="hospital"]'],
  pharmacy: ['["amenity"="pharmacy"]'],
  police: ['["amenity"="police"]'],
  courthouse: ['["amenity"="courthouse"]'],
  local_authority: ['["amenity"="townhall"]', '["office"="government"]'],
  insurance_office: ['["office"="insurance"]'],
  consulate: ['["office"="diplomatic"]', '["amenity"="embassy"]'],
  lawyer: ['["office"="lawyer"]'],
  bank: ['["amenity"="bank"]'],
};

/** The same categories as Nominatim special phrases and (class, type). */
const NOMINATIM: Record<PlaceCategory, { phrase: string; tags: string[] }> = {
  hospital: {
    phrase: "[hospital]",
    tags: ["amenity/hospital", "healthcare/hospital"],
  },
  pharmacy: { phrase: "[pharmacy]", tags: ["amenity/pharmacy"] },
  police: { phrase: "[police]", tags: ["amenity/police"] },
  courthouse: { phrase: "[courthouse]", tags: ["amenity/courthouse"] },
  local_authority: {
    phrase: "[town hall]",
    tags: ["amenity/townhall", "office/government"],
  },
  insurance_office: { phrase: "[insurance]", tags: ["office/insurance"] },
  consulate: {
    phrase: "[embassy]",
    tags: ["office/diplomatic", "amenity/embassy"],
  },
  lawyer: { phrase: "[lawyer]", tags: ["office/lawyer"] },
  bank: { phrase: "[bank]", tags: ["amenity/bank"] },
};

export function overpassQuery(
  category: PlaceCategory,
  latitude: number,
  longitude: number,
  radiusM: number,
) {
  const around = `(around:${Math.round(radiusM)},${latitude.toFixed(5)},${longitude.toFixed(5)})`;
  const parts = FILTERS[category].map((f) => `nwr${f}${around};`).join("");
  return `[out:json][timeout:20];(${parts});out center tags 60;`;
}

type OverpassElement = {
  type: "node" | "way" | "relation";
  id: number;
  lat?: number;
  lon?: number;
  center?: { lat: number; lon: number };
  tags?: Record<string, string>;
};

function address(tags: Record<string, string>): string | null {
  if (tags["addr:full"]) return tags["addr:full"];
  const street = [tags["addr:housenumber"], tags["addr:street"]]
    .filter(Boolean)
    .join(" ");
  const parts = [street, tags["addr:suburb"], tags["addr:city"]].filter(
    Boolean,
  );
  return parts.length ? parts.join(", ") : null;
}

function name(tags: Record<string, string>, language: string): string | null {
  const lang = language === "ary" ? "ar" : language;
  return tags[`name:${lang}`] ?? tags.name ?? tags.official_name ?? null;
}

export function toPlace(
  element: OverpassElement,
  category: PlaceCategory,
  origin: { latitude: number; longitude: number },
  language: string,
  country: string | null,
  now: Date,
): Place | null {
  const tags = element.tags ?? {};
  const lat = element.lat ?? element.center?.lat;
  const lng = element.lon ?? element.center?.lon;
  const label = name(tags, language);
  if (!label || !validCoordinate(lat, lng)) return null;
  // Places mapped as gone or disused aren't help.
  if (tags["disused:amenity"] || tags["abandoned:amenity"]) return null;
  const hours: PlaceHours = tags.opening_hours
    ? { kind: "listed", lines: [tags.opening_hours.slice(0, 200)] }
    : { kind: "unknown" };
  const point = { latitude: lat as number, longitude: lng as number };
  return {
    id: `osm:${element.type}/${element.id}`,
    provider: "osm",
    name: label.slice(0, 160),
    address: address(tags)?.slice(0, 200) ?? null,
    category,
    ...point,
    distanceM: distanceM(origin, point),
    phone: cleanPhone(tags.phone ?? tags["contact:phone"], country),
    website: cleanWebsite(tags.website ?? tags["contact:website"]),
    hours,
    emergency: category === "hospital" && tags.emergency === "yes",
    providerUrl: `https://www.openstreetmap.org/${element.type}/${element.id}`,
    retrievedAt: now.toISOString(),
  };
}

type NominatimRow = {
  osm_type?: "node" | "way" | "relation";
  osm_id?: number;
  category?: string;
  type?: string;
  name?: string;
  lat?: string;
  lon?: string;
  extratags?: Record<string, string> | null;
  address?: Record<string, string>;
  namedetails?: Record<string, string> | null;
};

/** Category search in a box around the point (Nominatim special phrases). */
async function nominatimSearch(
  request: Parameters<PlacesProvider["search"]>[0],
  now: Date,
): Promise<Place[]> {
  const { phrase, tags } = NOMINATIM[request.category];
  const dLat = request.radiusM / 111_320;
  const dLng =
    request.radiusM / (111_320 * Math.cos((request.latitude * Math.PI) / 180));
  const url = new URL("/search", nominatimUrl());
  url.searchParams.set("q", phrase);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "30");
  url.searchParams.set("extratags", "1");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("namedetails", "1");
  url.searchParams.set(
    "accept-language",
    request.language === "ary" ? "ar" : request.language,
  );
  url.searchParams.set("bounded", "1");
  url.searchParams.set(
    "viewbox",
    [
      request.longitude - dLng,
      request.latitude + dLat,
      request.longitude + dLng,
      request.latitude - dLat,
    ]
      .map((v) => v.toFixed(5))
      .join(","),
  );
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Nominatim ${response.status}`);
  const rows = (await response.json()) as NominatimRow[];
  return rows
    .filter(
      (r) => tags.includes(`${r.category}/${r.type}`) && r.osm_type && r.osm_id,
    )
    .map((r) => {
      const a = r.address ?? {};
      return toPlace(
        {
          type: r.osm_type!,
          id: r.osm_id!,
          lat: Number(r.lat),
          lon: Number(r.lon),
          tags: {
            ...(r.namedetails ?? {}),
            ...(r.name && !r.namedetails?.name ? { name: r.name } : {}),
            ...(r.extratags ?? {}),
            ...(a.road ? { "addr:street": a.road } : {}),
            ...(a.house_number ? { "addr:housenumber": a.house_number } : {}),
            ...((a.suburb ?? a.neighbourhood)
              ? { "addr:suburb": (a.suburb ?? a.neighbourhood)! }
              : {}),
            ...((a.city ?? a.town ?? a.village)
              ? { "addr:city": (a.city ?? a.town ?? a.village)! }
              : {}),
          },
        },
        request.category,
        request,
        request.language,
        request.country,
        now,
      );
    })
    .filter(
      (p): p is Place => p !== null && p.distanceM <= request.radiusM * 1.5,
    );
}

export const osmProvider: PlacesProvider = {
  name: "osm",
  attribution: "© OpenStreetMap contributors",

  async search(request) {
    const now = new Date();
    const query = overpassQuery(
      request.category,
      request.latitude,
      request.longitude,
      request.radiusM,
    );
    for (const endpoint of overpassUrls()) {
      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "User-Agent": USER_AGENT,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: `data=${encodeURIComponent(query)}`,
          signal: AbortSignal.timeout(OVERPASS_TIMEOUT_MS),
        });
        if (!response.ok) continue;
        const body = (await response.json()) as {
          elements?: OverpassElement[];
        };
        return (body.elements ?? [])
          .map((e) =>
            toPlace(
              e,
              request.category,
              request,
              request.language,
              request.country,
              now,
            ),
          )
          .filter((p): p is Place => p !== null);
      } catch {
        // Busy or slow: the next server, then Nominatim.
      }
    }
    return nominatimSearch(request, now);
  },

  async geocode(query, language, country) {
    // The incident's country first; anywhere if nothing matches there.
    if (country) {
      const local = await nominatimGeocode(query, language, country);
      if (local.length > 0) return local;
    }
    return nominatimGeocode(query, language, null);
  },
};

async function nominatimGeocode(
  query: string,
  language: string,
  country: string | null,
): Promise<GeocodeResult[]> {
  const url = new URL("/search", nominatimUrl());
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "5");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("accept-language", language === "ary" ? "ar" : language);
  if (country) url.searchParams.set("countrycodes", country.toLowerCase());
  const response = await fetch(url, {
    headers: { "User-Agent": USER_AGENT },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`Nominatim ${response.status}`);
  const rows = (await response.json()) as {
    display_name?: string;
    lat?: string;
    lon?: string;
    address?: { country_code?: string };
  }[];
  return rows
    .map((r): GeocodeResult | null => {
      const lat = Number(r.lat);
      const lng = Number(r.lon);
      if (!r.display_name || !validCoordinate(lat, lng)) return null;
      return {
        label: r.display_name.slice(0, 200),
        latitude: lat,
        longitude: lng,
        country: r.address?.country_code?.toUpperCase() ?? null,
      };
    })
    .filter((r): r is GeocodeResult => r !== null);
}
