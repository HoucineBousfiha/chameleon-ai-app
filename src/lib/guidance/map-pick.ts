import { router } from "expo-router";

// "Choose on a map" for nearby help (iOS: Apple Maps): opens the map screen
// (src/app/incident/[id]/pick-place.tsx) and waits for the point the person
// chose, or null if they closed it. One request at a time.

export type MapPoint = { latitude: number; longitude: number };

let pending: ((point: MapPoint | null) => void) | null = null;

export function pickPlaceOnMap(incidentId: string, start: MapPoint | null): Promise<MapPoint | null> {
  settleMapPick(null);
  return new Promise((resolve) => {
    pending = resolve;
    router.push({
      pathname: "/incident/[id]/pick-place",
      params: {
        id: incidentId,
        ...(start ? { lat: String(start.latitude), lng: String(start.longitude) } : {}),
      },
    });
  });
}

export function settleMapPick(point: MapPoint | null) {
  const resolve = pending;
  pending = null;
  resolve?.(point);
}
