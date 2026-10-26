// Decides whether this cold start is the first launch (onboarding not finished)
// or an everyday launch (land on Home). See BLOOM-SPEC.md, section 2.
//
// Storage is injected so this file has no dependency. Back it with a store that
// can be read synchronously before the native splash hides, for example
// expo-sqlite/kv-store (check the SDK 58 docs for its exact API).

import type { LaunchFlow } from "./bloom-config";

export interface SyncKeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export const LAUNCH_KEYS = {
  onboardingCompletedAt: "onboarding.completedAt",
  language: "app.language",
} as const;

export type AppLanguage = "en" | "fr" | "ar" | "ary";
const LANGUAGES: readonly AppLanguage[] = ["en", "fr", "ar", "ary"];

/**
 * Read once per cold start, before the first render. Anything unreadable or
 * inconsistent falls back to "first", never to Home without a language.
 */
export function getLaunchFlow(store: SyncKeyValueStore): LaunchFlow {
  try {
    const completedAt = store.getItem(LAUNCH_KEYS.onboardingCompletedAt);
    const language = store.getItem(LAUNCH_KEYS.language);
    if (!completedAt || Number.isNaN(Date.parse(completedAt))) return "first";
    if (!language || !LANGUAGES.includes(language as AppLanguage)) return "first";
    return "home";
  } catch {
    return "first";
  }
}

/** Call when the user picks a language. This alone does not finish onboarding. */
export function saveLanguage(store: SyncKeyValueStore, language: AppLanguage) {
  store.setItem(LAUNCH_KEYS.language, language);
}

/** Call from the last onboarding step (the disclaimer), once accepted. */
export function completeOnboarding(store: SyncKeyValueStore, now: Date = new Date()) {
  store.setItem(LAUNCH_KEYS.onboardingCompletedAt, now.toISOString());
}

/** Dev/QA only: the next cold start shows the first-launch flow again. */
export function resetOnboarding(store: SyncKeyValueStore) {
  store.removeItem(LAUNCH_KEYS.onboardingCompletedAt);
}
