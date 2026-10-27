import { colorScheme } from "nativewind";
import { useSyncExternalStore } from "react";
import { Platform } from "react-native";

import { preferences } from "@/lib/storage";

// The in-app Appearance setting. "system" follows the phone. NativeWind's
// colorScheme.set() also overrides the native appearance, so the tab bar,
// sheets, alerts and `dark:` classes all follow it.

export type AppearanceSetting = "system" | "light" | "dark";

export const APPEARANCE_OPTIONS: readonly AppearanceSetting[] = [
  "system",
  "light",
  "dark",
];

const KEY = "app.appearance";

function read(): AppearanceSetting {
  const value = preferences.get(KEY);
  return value === "light" || value === "dark" ? value : "system";
}

let current = read();
const listeners = new Set<() => void>();

// Native only: on web (including server rendering for the API build) NativeWind
// can't set a scheme, and the web app isn't a target.
function apply(setting: AppearanceSetting) {
  if (Platform.OS !== "web") colorScheme.set(setting);
}

// Applied once at startup, before the first render (imported by the root layout).
apply(current);

export function getAppearance(): AppearanceSetting {
  return current;
}

export function setAppearance(next: AppearanceSetting) {
  if (next === current) return;
  current = next;
  preferences.set(KEY, next);
  apply(next);
  listeners.forEach((listener) => listener());
}

export function useAppearance(): AppearanceSetting {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, getAppearance);
}
