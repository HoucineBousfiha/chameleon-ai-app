import Constants from "expo-constants";
import { useSyncExternalStore } from "react";

// When the server stops serving this build (HTTP 426, src/lib/app-version.ts):
// remembered for this run, so <UpdateRequiredGate /> in the root layout can
// show "Update the app". Set from apiFetch, which every request goes through.

/** This build's version, as sent with every API request. */
export const appVersion: string = Constants.expoConfig?.version ?? "0.0.0";

let required: { minimumVersion: string; at: number } | null = null;
const listeners = new Set<() => void>();

export function noteUpdateRequired(minimumVersion: string) {
  required = { minimumVersion, at: Date.now() };
  listeners.forEach((listener) => listener());
}

/** The latest refusal, or null while this build is served. */
export function useUpdateRequired() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => required,
  );
}
