// Decides whether this cold start is the first launch (onboarding not finished)
// or an everyday launch (land on Home). See design/splash/BLOOM-SPEC.md, section 2.

import { useSyncExternalStore } from "react";

import { isAppLanguage, type AppLanguage } from "@/i18n/languages";
import { preferences } from "@/lib/storage";

export type LaunchFlow = "first" | "home";

const KEYS = {
  onboardingCompletedAt: "onboarding.completedAt",
  language: "app.language",
  disclaimerVersion: "disclaimer.acceptedVersion",
  disclaimerAcceptedAt: "disclaimer.acceptedAt",
} as const;

/**
 * Anything unreadable or inconsistent falls back to "first", never to Home
 * without a language.
 */
function readLaunchFlow(): LaunchFlow {
  const completedAt = preferences.get(KEYS.onboardingCompletedAt);
  if (!completedAt || Number.isNaN(Date.parse(completedAt))) return "first";
  if (!isAppLanguage(preferences.get(KEYS.language))) return "first";
  return "home";
}

// Read once per cold start. Later changes (finishing onboarding) go through
// the setters below so every subscriber sees them.
let flow = readLaunchFlow();
const listeners = new Set<() => void>();

function setFlow(next: LaunchFlow) {
  if (next === flow) return;
  flow = next;
  listeners.forEach((listener) => listener());
}

export function getLaunchFlow(): LaunchFlow {
  return flow;
}

export function useLaunchFlow(): LaunchFlow {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, getLaunchFlow);
}

export function getSavedLanguage(): AppLanguage | null {
  const language = preferences.get(KEYS.language);
  return isAppLanguage(language) ? language : null;
}

/** Call when the user confirms a language. This alone does not finish onboarding. */
export function saveLanguage(language: AppLanguage) {
  preferences.set(KEYS.language, language);
}

/**
 * Bump when the disclaimer text changes in substance, so we know which
 * version each user accepted (and can ask again later).
 */
export const DISCLAIMER_VERSION = 1;

/**
 * The last onboarding step: records which disclaimer was accepted, and when,
 * then finishes onboarding.
 */
export function acceptDisclaimer(now: Date = new Date()) {
  preferences.set(KEYS.disclaimerVersion, String(DISCLAIMER_VERSION));
  preferences.set(KEYS.disclaimerAcceptedAt, now.toISOString());
  preferences.set(KEYS.onboardingCompletedAt, now.toISOString());
  setFlow("home");
}

/** Dev/QA only: back to the first-launch flow, keeping the chosen language. */
export function resetOnboarding() {
  preferences.remove(KEYS.onboardingCompletedAt);
  preferences.remove(KEYS.disclaimerVersion);
  preferences.remove(KEYS.disclaimerAcceptedAt);
  setFlow("first");
}
