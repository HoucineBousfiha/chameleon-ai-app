import * as Localization from "expo-localization";
import * as Location from "expo-location";
import { useSyncExternalStore } from "react";
import { AppState } from "react-native";

import { apiFetch } from "@/lib/api";
import {
  defaultEntries,
  FALLBACK_EMERGENCY_NUMBERS,
  parseEmergencyNumbers,
  REVIEWED_EMERGENCY_NUMBERS,
  STRIP_SIZE,
  type EmergencyEntry,
  type EmergencyNumber,
} from "@/lib/emergency";
import { customEntries, subscribeCustomNumbers } from "@/lib/emergency-custom";
import { installId } from "@/lib/events/track";
import {
  normalizeCountry,
  REGION_SOURCES,
  resolveRegion,
  type Region,
  type RegionHints,
  type RegionSource,
  type RegionResponse,
} from "@/lib/region/resolve";
import { preferences } from "@/lib/storage";

// Region detection on the phone. Nothing here is ever waited on and nothing
// is ever asked of the person:
// - The emergency numbers are read synchronously from what's stored, so the
//   strip is complete on the first frame (offline too).
// - In the background, the phone's hints go to /api/region, which decides
//   the country and answers with its numbers (researched once per country on
//   the server). A country being researched is asked about again a few
//   seconds later; first launch's onboarding easily covers that wait.

const KEYS = {
  state: "region.v1",
  gps: "region.gps",
  manual: "region.manual",
} as const;
const ENDPOINT = "/api/region";
/** Ask the server again after this long, even if nothing changed. */
const RECHECK_AFTER_MS = 6 * 60 * 60 * 1000;
/** A GPS country older than this no longer says where the phone is. */
const GPS_MAX_AGE_MS = 24 * 60 * 60 * 1000;
const GPS_TIMEOUT_MS = 4000;
/** Seconds between asks while the server researches a new country. */
const PENDING_RETRY_S = [4, 8, 15, 30, 60, 120];
/** Countries whose numbers are kept for offline use (travel back and forth). */
const MAX_CACHED_COUNTRIES = 8;
/**
 * The loading look never outlasts this: an emergency strip must always have
 * a number to call, so after it the fallback shows (the asks go on).
 */
const LOOKUP_MAX_MS = 60_000;

/** The country whose numbers are being fetched, and since when. */
let lookup: { country: string; since: number } | null = null;

type Stored = {
  /** The server's answer for `hintsKey`. */
  region: Region | null;
  hintsKey: string;
  checkedAt: number;
  /** Last known numbers per country, most recent last. */
  numbers: Record<string, EmergencyNumber[]>;
};

export type EmergencyInfo = {
  /** Where the numbers apply, or null if unknown (112 is shown then). */
  country: string | null;
  /** Which signal decided the country. */
  source: RegionSource | null;
  /** Every number for the country: the person's own list, or the defaults. */
  entries: EmergencyEntry[];
  /** The first few: the strip on Home and Record. */
  strip: EmergencyEntry[];
  /** True when the person changed this country's numbers. */
  customized: boolean;
  /**
   * True while a country with no known numbers yet is being fetched: show
   * skeletons. `entries` still holds the fallback, so a call always works.
   */
  loading: boolean;
};

function readStored(): Stored | null {
  try {
    const parsed = JSON.parse(preferences.get(KEYS.state) ?? "null");
    if (typeof parsed !== "object" || parsed === null) return null;
    const region =
      parsed.region &&
      normalizeCountry(parsed.region.country) &&
      REGION_SOURCES.includes(parsed.region.source)
        ? (parsed.region as Region)
        : null;
    const numbers: Record<string, EmergencyNumber[]> = {};
    for (const [country, list] of Object.entries(parsed.numbers ?? {})) {
      const valid = parseEmergencyNumbers(list);
      if (normalizeCountry(country) && valid) numbers[country] = valid;
    }
    return {
      region,
      hintsKey: String(parsed.hintsKey ?? ""),
      checkedAt: Number(parsed.checkedAt) || 0,
      numbers,
    };
  } catch {
    return null;
  }
}

function writeStored(stored: Stored) {
  try {
    preferences.set(KEYS.state, JSON.stringify(stored));
  } catch {
    // Storage full or unavailable: the next launch asks the server again.
  }
}

function cachedGpsCountry(): string | null {
  try {
    const { country, at } = JSON.parse(preferences.get(KEYS.gps) ?? "{}");
    return Date.now() - Number(at) < GPS_MAX_AGE_MS
      ? normalizeCountry(country)
      : null;
  } catch {
    return null;
  }
}

/** The country picked in Settings, or null to detect it. */
export function manualCountry(): string | null {
  return normalizeCountry(preferences.get(KEYS.manual));
}

/**
 * Picks the country by hand (null: back to automatic). The numbers switch at
 * once, then the server is asked for the new country's numbers.
 */
export function setManualCountry(country: string | null) {
  const code = normalizeCountry(country);
  if (code) preferences.set(KEYS.manual, code);
  else preferences.remove(KEYS.manual);
  update();
  // A new country gets the full round of asks while it's researched.
  restartRetries();
  // Loading at once, even if an earlier request is still out.
  startLookup();
  void refreshRegion();
}

/** The country detection alone would pick (shown next to "Automatic"). */
export function detectedCountry(): string | null {
  const hints = { ...localHints(), manual: null };
  const stored = readStored();
  if (stored?.region && stored.region.source !== "manual")
    return stored.region.country;
  return resolveRegion(hints)?.country ?? null;
}

/** The phone's own hints, synchronously. */
function localHints(): RegionHints {
  return {
    manual: manualCountry(),
    gps: cachedGpsCountry(),
    timeZone: Localization.getCalendars()[0]?.timeZone ?? null,
    locale: normalizeCountry(Localization.getLocales()[0]?.regionCode),
  };
}

/**
 * The same hints, for the server to decide an incident's country when it's
 * sent for analysis (country codes and the time zone name only).
 */
export function regionHints(): RegionHints {
  return localHints();
}

const hintsKeyOf = (hints: RegionHints) =>
  [hints.manual ?? "", hints.gps, hints.timeZone, hints.locale].join("|");

function compute(): EmergencyInfo {
  const hints = localHints();
  const stored = readStored();
  // The server's answer (which also knows the IP country) while the hints
  // it was given still hold; otherwise, e.g. just landed abroad, the
  // phone's own guess until the server answers again.
  const region =
    stored && stored.hintsKey === hintsKeyOf(hints)
      ? (stored.region ?? resolveRegion(hints))
      : resolveRegion(hints);
  const country = region?.country ?? null;
  const known =
    country &&
    (REVIEWED_EMERGENCY_NUMBERS[country] ?? stored?.numbers[country]);
  const numbers = known || FALLBACK_EMERGENCY_NUMBERS;
  // The person's own list wins. It's never empty (the last number can't be
  // deleted); if storage held an empty one anyway, the defaults show.
  const own = customEntries(country);
  const custom = own && own.length > 0 ? own : null;
  const entries = custom ?? defaultEntries(numbers);
  return {
    country,
    source: region?.source ?? null,
    entries,
    strip: entries.slice(0, STRIP_SIZE),
    customized: custom !== null,
    loading:
      !known &&
      !custom &&
      lookup !== null &&
      lookup.country === country &&
      Date.now() - lookup.since < LOOKUP_MAX_MS,
  };
}

// The snapshot keeps its identity until something actually changes, as
// useSyncExternalStore requires.
let snapshot = compute();
const listeners = new Set<() => void>();

// Edits in Settings show on the strip at once.
subscribeCustomNumbers(() => update());

function update() {
  const next = compute();
  if (JSON.stringify(next) === JSON.stringify(snapshot)) return;
  snapshot = next;
  listeners.forEach((listener) => listener());
}

/** Called whenever the numbers change (country, the person's own list). */
export function subscribeEmergencyInfo(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** The emergency numbers for where the phone is. Never loading. */
export function useEmergencyInfo(): EmergencyInfo {
  return useSyncExternalStore(subscribeEmergencyInfo, () => snapshot);
}

/** For code outside React (e.g. the call event). */
export function currentEmergencyInfo(): EmergencyInfo {
  return snapshot;
}

/**
 * Country of the last known position, only if location access was already
 * granted (for incidents). Never asks, never starts the GPS.
 */
async function refreshGpsCountry() {
  try {
    const permission = await Location.getForegroundPermissionsAsync();
    if (!permission.granted) return;
    const position = await Location.getLastKnownPositionAsync({
      maxAge: GPS_MAX_AGE_MS,
    });
    if (!position) return;
    const places = await Promise.race([
      Location.reverseGeocodeAsync(position.coords),
      new Promise<null>((resolve) => setTimeout(resolve, GPS_TIMEOUT_MS, null)),
    ]);
    const country = normalizeCountry(places?.[0]?.isoCountryCode);
    if (country) {
      // The position's own time: an old fix shouldn't count as fresh.
      preferences.set(
        KEYS.gps,
        JSON.stringify({ country, at: position.timestamp }),
      );
    }
  } catch {
    // No location services or geocoder: the time zone decides.
  }
}

let inFlight = false;
/** Asked again while a request was out: the hints may have changed since. */
let askAgain = false;
let retryIndex = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let waitingForResearch = false;

function restartRetries() {
  if (retryTimer) clearTimeout(retryTimer);
  retryTimer = null;
  retryIndex = 0;
}

function scheduleRetry() {
  if (retryTimer || retryIndex >= PENDING_RETRY_S.length) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    void refreshRegion();
  }, PENDING_RETRY_S[retryIndex++] * 1000);
}

/** Asks the server where we are and which numbers apply. Never throws. */
export async function refreshRegion() {
  if (inFlight) {
    askAgain = true;
    return;
  }
  inFlight = true;
  startLookup();
  try {
    // A country picked by hand wins over GPS: don't wait on the geocoder.
    if (!manualCountry()) await refreshGpsCountry();
    const hints = localHints();
    const response = await apiFetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ installId: installId(), hints }),
    });
    if (!response.ok) {
      // Rate limited or server error: try again shortly.
      scheduleRetry();
      return;
    }
    const answer = (await response.json()) as RegionResponse;

    const region =
      answer.region &&
      normalizeCountry(answer.region.country) &&
      REGION_SOURCES.includes(answer.region.source)
        ? { country: answer.region.country, source: answer.region.source }
        : null;
    const numbers = parseEmergencyNumbers(answer.numbers);

    const previous = readStored();
    const cached = { ...previous?.numbers };
    if (region && numbers) {
      delete cached[region.country];
      cached[region.country] = numbers;
    }
    const kept = Object.entries(cached).slice(-MAX_CACHED_COUNTRIES);
    writeStored({
      region,
      hintsKey: hintsKeyOf(hints),
      checkedAt: Date.now(),
      numbers: Object.fromEntries(kept),
    });
    update();

    waitingForResearch = answer.pending === true;
    if (waitingForResearch) scheduleRetry();
    else retryIndex = 0;
  } catch {
    // Offline or server unreachable: keep what we have, try next time.
  } finally {
    inFlight = false;
    // The answer may be for hints that no longer hold (a country picked
    // while it was out): ask once more with the current ones.
    const again = askAgain;
    askAgain = false;
    if (again) void refreshRegion();
    // Nothing more on its way (answered, offline, or out of retries).
    else if (!retryTimer) endLookup();
  }
}

/** The current country's numbers are being fetched (no-op if known). */
function startLookup() {
  const { country } = snapshot;
  if (!country || lookup?.country === country) return;
  lookup = { country, since: Date.now() };
  // Ends the loading look at the latest after LOOKUP_MAX_MS.
  setTimeout(update, LOOKUP_MAX_MS);
  update();
}

function endLookup() {
  if (!lookup) return;
  lookup = null;
  update();
}

function isDue() {
  const stored = readStored();
  return (
    !stored ||
    waitingForResearch ||
    stored.hintsKey !== hintsKeyOf(localHints()) ||
    Date.now() - stored.checkedAt > RECHECK_AFTER_MS
  );
}

let started = false;

/** Called once at startup (root layout). */
export function startRegionDetection() {
  if (started) return;
  started = true;
  void refreshRegion();
  AppState.addEventListener("change", (state) => {
    if (state !== "active") {
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = null;
      endLookup();
      return;
    }
    // The time zone may have changed while away (travel): show the right
    // numbers at once, then confirm with the server.
    update();
    if (isDue()) {
      retryIndex = 0;
      void refreshRegion();
    }
  });
}
