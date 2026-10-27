// Security events from the app. Outcomes only: nothing biometric, nothing
// about what was unlocked.

import { appEvent, inngest } from "@/server/inngest/client";

export const securityEvidenceUnlock = inngest.createFunction(
  {
    id: "security-evidence-unlock",
    name: "Security: evidence unlock",
    triggers: appEvent("app/security.evidence-unlock"),
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, result, sentAt } = event.data;
      // "unprotected": the phone has no passcode, so evidence can't be locked.
      // Call the logger's methods on it: detached, they lose their `this`.
      if (result === "unprotected") {
        logger.warn("Evidence unlock", { installId, result, at: sentAt });
      } else {
        logger.info("Evidence unlock", { installId, result, at: sentAt });
      }
      return { installId, result, at: sentAt };
    });
  },
);

export const securityFunctions = [securityEvidenceUnlock];
