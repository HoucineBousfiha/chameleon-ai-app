// Emergency calls started from the app, and changes to the person's own
// numbers. Logged so we can see the strip is used and working; never blocks
// or delays the call itself (the app opens the dialer whether or not this
// event is delivered).

import { appEvent, inngest } from "@/server/inngest/client";

export const emergencyCallStarted = inngest.createFunction(
  {
    id: "emergency-call-started",
    name: "Emergency: call started",
    triggers: appEvent("app/emergency.call-started"),
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, service, number, country, screen, sentAt } =
        event.data;
      logger.info("Emergency call started", {
        installId,
        service,
        number,
        country,
        screen,
        at: sentAt,
      });
      return { installId, service, number, country, screen, at: sentAt };
    });
  },
);

export const emergencyNumbersEdited = inngest.createFunction(
  {
    id: "emergency-numbers-edited",
    name: "Emergency: numbers edited",
    triggers: [
      appEvent("app/emergency.number-added"),
      appEvent("app/emergency.number-updated"),
      appEvent("app/emergency.number-deleted"),
      appEvent("app/emergency.numbers-reordered"),
      appEvent("app/emergency.numbers-restored"),
    ],
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      // The person's own list stays on the phone; this is what changed.
      const { installId, sentAt, ...change } = event.data;
      logger.info("Emergency numbers edited", {
        installId,
        action: event.name,
        ...change,
        at: sentAt,
      });
      return { installId, action: event.name, ...change, at: sentAt };
    });
  },
);

export const emergencyFunctions = [
  emergencyCallStarted,
  emergencyNumbersEdited,
];
