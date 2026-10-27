import { emergencyFunctions } from "@/server/inngest/functions/emergency";
import { incidentFunctions } from "@/server/inngest/functions/incidents";
import { onboardingFunctions } from "@/server/inngest/functions/onboarding";
import { settingsFunctions } from "@/server/inngest/functions/settings";

/** Every Inngest function the app serves. Add new groups here. */
export const functions = [
  ...onboardingFunctions,
  ...settingsFunctions,
  ...emergencyFunctions,
  ...incidentFunctions,
];
