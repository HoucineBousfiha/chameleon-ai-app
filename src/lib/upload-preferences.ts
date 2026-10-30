import { useSyncExternalStore } from "react";

import { preferences } from "@/lib/storage";

// "Upload videos on Wi-Fi only" (PLAN.md Phase 6): when on, an incident
// with a video waits for Wi-Fi before it's sent (photos and voice notes
// are small and go on any connection). Off by default. Kept on the device.

const KEY = "uploads.wifiOnlyVideo";
const listeners = new Set<() => void>();

export function wifiOnlyVideo(): boolean {
  return preferences.get(KEY) === "1";
}

export function setWifiOnlyVideo(on: boolean) {
  if (on) preferences.set(KEY, "1");
  else preferences.remove(KEY);
  listeners.forEach((l) => l());
}

export function useWifiOnlyVideo(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    wifiOnlyVideo,
  );
}
