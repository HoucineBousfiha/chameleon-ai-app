// Emergency calls started from the app. Logged so we can see the strip is
// used and working; never blocks or delays the call itself (the app opens
// the dialer whether or not this event is delivered).

import { EMERGENCY_NUMBERS } from "@/lib/emergency";
import { appEvent, inngest } from "@/server/inngest/client";

export const emergencyCallStarted = inngest.createFunction(
  {
    id: "emergency-call-started",
    name: "Emergency: call started",
    triggers: appEvent("app/emergency.call-started"),
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, service, screen, sentAt } = event.data;
      const number = EMERGENCY_NUMBERS[service];
      logger.info("Emergency call started", {
        installId,
        service,
        number,
        screen,
        at: sentAt,
      });
      return { installId, service, number, screen, at: sentAt };
    });
  },
);

export const emergencyFunctions = [emergencyCallStarted];
