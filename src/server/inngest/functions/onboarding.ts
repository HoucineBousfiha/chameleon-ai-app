// One Inngest function per onboarding action, so each shows up as its own
// named run in the Inngest dashboard. For now they validate and log; once the
// database exists (PLAN.md Phase 2) the "record" steps write to Neon.

import { DISCLAIMER_VERSION } from "@/lib/disclaimer";
import { appEvent, inngest } from "@/server/inngest/client";

export const onboardingStarted = inngest.createFunction(
  {
    id: "onboarding-started",
    name: "Onboarding: started",
    triggers: appEvent("app/onboarding.started"),
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, language, platform } = event.data;
      logger.info("Onboarding started", { installId, language, platform });
      return { installId, language, platform };
    });
  },
);

export const onboardingStepViewed = inngest.createFunction(
  {
    id: "onboarding-step-viewed",
    name: "Onboarding: step viewed",
    triggers: appEvent("app/onboarding.step-viewed"),
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, step: screen, language } = event.data;
      logger.info("Onboarding step viewed", { installId, screen, language });
      return { installId, screen, language };
    });
  },
);

export const onboardingLanguageConfirmed = inngest.createFunction(
  {
    id: "onboarding-language-confirmed",
    name: "Onboarding: language confirmed",
    triggers: appEvent("app/onboarding.language-confirmed"),
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, language, suggested } = event.data;
      const changedFromSuggestion = language !== suggested;
      logger.info("Language confirmed", {
        installId,
        language,
        suggested,
        changedFromSuggestion,
      });
      return { installId, language, suggested, changedFromSuggestion };
    });
  },
);

export const onboardingDisclaimerAccepted = inngest.createFunction(
  {
    id: "onboarding-disclaimer-accepted",
    name: "Onboarding: disclaimer accepted",
    triggers: appEvent("app/onboarding.disclaimer-accepted"),
  },
  async ({ event, step, logger }) => {
    // An older app build may still show an older disclaimer: flag it.
    const check = await step.run("check-version", () => {
      const accepted = event.data.disclaimerVersion;
      return {
        accepted,
        current: DISCLAIMER_VERSION,
        isCurrent: accepted === DISCLAIMER_VERSION,
      };
    });
    if (!check.isCurrent) {
      logger.warn("Outdated disclaimer accepted", {
        installId: event.data.installId,
        ...check,
      });
    }

    return step.run("record", () => {
      const { installId, language, sentAt } = event.data;
      logger.info("Disclaimer accepted", {
        installId,
        language,
        version: check.accepted,
        acceptedAt: sentAt,
      });
      return {
        installId,
        language,
        version: check.accepted,
        acceptedAt: sentAt,
      };
    });
  },
);

export const onboardingCompleted = inngest.createFunction(
  {
    id: "onboarding-completed",
    name: "Onboarding: completed",
    triggers: appEvent("app/onboarding.completed"),
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, language, disclaimerVersion, durationMs } = event.data;
      const durationSeconds =
        durationMs === null ? null : Math.round(durationMs / 1000);
      logger.info("Onboarding completed", {
        installId,
        language,
        disclaimerVersion,
        durationSeconds,
      });
      return { installId, language, disclaimerVersion, durationSeconds };
    });
  },
);

export const onboardingFunctions = [
  onboardingStarted,
  onboardingStepViewed,
  onboardingLanguageConfirmed,
  onboardingDisclaimerAccepted,
  onboardingCompleted,
];
