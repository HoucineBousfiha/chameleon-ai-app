import { Platform } from "react-native";

import { i18n } from "@/i18n";
import { isAppLanguage, type AppLanguage } from "@/i18n/languages";
import type { OnboardingStep } from "@/lib/events/catalog";
import { DISCLAIMER_VERSION } from "@/lib/disclaimer";
import { track } from "@/lib/events/track";
import {
  markOnboardingStarted,
  onboardingElapsedMs,
} from "@/lib/launch/launch-flow";

// The onboarding funnel, as Inngest events. One call per user action.

function currentLanguage(): AppLanguage {
  return isAppLanguage(i18n.language) ? i18n.language : "en";
}

/** Once per install, when the first onboarding screen appears. */
export function trackOnboardingStarted() {
  if (!markOnboardingStarted()) return;
  track("app/onboarding.started", {
    language: currentLanguage(),
    platform: Platform.OS,
  });
}

export function trackStepViewed(step: OnboardingStep) {
  track("app/onboarding.step-viewed", { step, language: currentLanguage() });
}

export function trackLanguageConfirmed(
  language: AppLanguage,
  suggested: AppLanguage,
) {
  track("app/onboarding.language-confirmed", { language, suggested });
}

/** The slide-to-confirm. */
export function trackDisclaimerAccepted() {
  track("app/onboarding.disclaimer-accepted", {
    disclaimerVersion: DISCLAIMER_VERSION,
    language: currentLanguage(),
  });
}

/** Onboarding is done: Home from now on. */
export function trackOnboardingCompleted() {
  track("app/onboarding.completed", {
    language: currentLanguage(),
    disclaimerVersion: DISCLAIMER_VERSION,
    durationMs: onboardingElapsedMs(),
  });
}

/** Accepting the disclaimer also ended onboarding (a capture made during it). */
export function trackOnboardingFinished() {
  trackDisclaimerAccepted();
  trackOnboardingCompleted();
}
