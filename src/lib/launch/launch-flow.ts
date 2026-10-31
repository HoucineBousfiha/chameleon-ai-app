// Decides whether this cold start is the first launch (onboarding not finished)
// or an everyday launch (land on Home). See design/splash/BLOOM-SPEC.md, section 2.

import { useSyncExternalStore } from "react";

import { isAppLanguage, type AppLanguage } from "@/i18n/languages";
import { DISCLAIMER_VERSION } from "@/lib/disclaimer";
import { preferences } from "@/lib/storage";

export type LaunchFlow = "first" | "home";

const KEYS = {
  onboardingCompletedAt: "onboarding.completedAt",
  language: "app.language",
  disclaimerVersion: "disclaimer.acceptedVersion",
  disclaimerAcceptedAt: "disclaimer.acceptedAt",
  onboardingStartedAt: "onboarding.startedAt",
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
 * The last onboarding step: records which disclaimer was accepted, and when,
 * then finishes onboarding.
 */
export function acceptDisclaimer(now: Date = new Date()) {
  preferences.set(KEYS.disclaimerVersion, String(DISCLAIMER_VERSION));
  preferences.set(KEYS.disclaimerAcceptedAt, now.toISOString());
  preferences.set(KEYS.onboardingCompletedAt, now.toISOString());
  setFlow("home");
}

/** The disclaimer version accepted on this device, and when (null: none). */
export function disclaimerAcceptance(): { version: number; acceptedAt: string } | null {
  const version = Number(preferences.get(KEYS.disclaimerVersion));
  const acceptedAt = preferences.get(KEYS.disclaimerAcceptedAt);
  if (!Number.isInteger(version) || version < 1 || !acceptedAt) return null;
  return { version, acceptedAt };
}

/** Onboarding is done but its disclaimer has changed since it was accepted. */
export function needsDisclaimerUpdate(): boolean {
  if (flow !== "home") return false;
  return (disclaimerAcceptance()?.version ?? 0) < DISCLAIMER_VERSION;
}

/** Accepting the current text again, after it changed (onboarding stays done). */
export function acceptUpdatedDisclaimer(now: Date = new Date()) {
  preferences.set(KEYS.disclaimerVersion, String(DISCLAIMER_VERSION));
  preferences.set(KEYS.disclaimerAcceptedAt, now.toISOString());
}

/**
 * Records when onboarding first started on this install. Returns true the
 * first time only, so the "started" event is sent once.
 */
export function markOnboardingStarted(now: Date = new Date()): boolean {
  if (preferences.get(KEYS.onboardingStartedAt)) return false;
  preferences.set(KEYS.onboardingStartedAt, now.toISOString());
  return true;
}

/** ms since onboarding started, or null if the start wasn't recorded. */
export function onboardingElapsedMs(now: Date = new Date()): number | null {
  const startedAt = Date.parse(preferences.get(KEYS.onboardingStartedAt) ?? "");
  return Number.isNaN(startedAt)
    ? null
    : Math.max(0, now.getTime() - startedAt);
}

/** Dev/QA only: back to the first-launch flow, keeping the chosen language. */
export function resetOnboarding() {
  preferences.remove(KEYS.onboardingCompletedAt);
  preferences.remove(KEYS.disclaimerVersion);
  preferences.remove(KEYS.disclaimerAcceptedAt);
  preferences.remove(KEYS.onboardingStartedAt);
  setFlow("first");
}
