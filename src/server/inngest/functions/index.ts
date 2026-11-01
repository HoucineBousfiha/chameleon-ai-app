import { accountFunctions } from "@/server/inngest/functions/account";
import { analysisFunctions } from "@/server/inngest/functions/analysis";
import { authFunctions } from "@/server/inngest/functions/auth";
import { billingFunctions } from "@/server/inngest/functions/billing";
import { emergencyFunctions } from "@/server/inngest/functions/emergency";
import { fastAccessFunctions } from "@/server/inngest/functions/fast-access";
import { guidanceFunctions } from "@/server/inngest/functions/guidance";
import { incidentFunctions } from "@/server/inngest/functions/incidents";
import { onboardingFunctions } from "@/server/inngest/functions/onboarding";
import { pushFunctions } from "@/server/inngest/functions/push";
import { regionFunctions } from "@/server/inngest/functions/region";
import { retentionFunctions } from "@/server/inngest/functions/retention";
import { securityFunctions } from "@/server/inngest/functions/security";
import { settingsFunctions } from "@/server/inngest/functions/settings";
import { userFunctions } from "@/server/inngest/functions/users";

/** Every Inngest function the app serves. Add new groups here. */
export const functions = [
  ...onboardingFunctions,
  ...settingsFunctions,
  ...emergencyFunctions,
  ...incidentFunctions,
  ...securityFunctions,
  ...authFunctions,
  ...userFunctions,
  ...analysisFunctions,
  ...guidanceFunctions,
  ...pushFunctions,
  ...accountFunctions,
  ...regionFunctions,
  ...fastAccessFunctions,
  ...billingFunctions,
  ...retentionFunctions,
];
