import * as Location from "expo-location";

import type { IncidentLocation } from "@/lib/incidents/repository";

// Where an incident happened, from the phone's location. Stored only on the
// device (the incident row); never sent in events.

const FIX_TIMEOUT_MS = 15_000;
const LAST_KNOWN_MAX_AGE_MS = 2 * 60_000;

export type LocatePermission =
  "granted" | "undetermined" | "denied" | "blocked";

export type LocateResult =
  | { ok: true; location: IncidentLocation }
  | { ok: false; reason: "denied" | "blocked" | "unavailable" };

export async function getLocatePermission(): Promise<LocatePermission> {
  const permission = await Location.getForegroundPermissionsAsync();
  if (permission.granted) return "granted";
  if (permission.status === "undetermined") return "undetermined";
  return permission.canAskAgain ? "denied" : "blocked";
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), ms)),
  ]);
}

/**
 * The current position with a readable address. With `ask`, requests the
 * permission if it can; without, only works when it's already granted.
 */
export async function locateHere({
  ask,
}: {
  ask: boolean;
}): Promise<LocateResult> {
  let permission = await Location.getForegroundPermissionsAsync();
  if (!permission.granted && ask && permission.canAskAgain) {
    permission = await Location.requestForegroundPermissionsAsync();
  }
  if (!permission.granted) {
    return { ok: false, reason: permission.canAskAgain ? "denied" : "blocked" };
  }

  try {
    const position =
      (await withTimeout(
        Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        }),
        FIX_TIMEOUT_MS,
      )) ??
      (await Location.getLastKnownPositionAsync({
        maxAge: LAST_KNOWN_MAX_AGE_MS,
        requiredAccuracy: 200,
      }));
    if (!position) return { ok: false, reason: "unavailable" };

    const { latitude, longitude, accuracy } = position.coords;
    let address: string | null = null;
    let city: string | null = null;
    try {
      const [place] = await Location.reverseGeocodeAsync({
        latitude,
        longitude,
      });
      if (place) {
        const street = [place.street, place.streetNumber]
          .filter(Boolean)
          .join(" ");
        address =
          [
            place.name !== street ? place.name : null,
            street || null,
            place.district,
          ]
            .filter((part, i, all) => part && all.indexOf(part) === i)
            .join(", ") || null;
        city = place.city ?? place.subregion ?? place.region ?? null;
      }
    } catch {
      // Offline or rate-limited: keep the coordinates, the address can wait.
    }

    return {
      ok: true,
      location: {
        latitude,
        longitude,
        accuracyM: accuracy ?? null,
        address,
        city,
        locatedAt: new Date(position.timestamp).toISOString(),
      },
    };
  } catch {
    return { ok: false, reason: "unavailable" };
  }
}
