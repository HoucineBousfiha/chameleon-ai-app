// The app opened from outside it: a quick action, widget, control or tile.
// Logged to see which entry points people actually use in an emergency.

import { appEvent, inngest } from "@/server/inngest/client";

export const fastAccessOpened = inngest.createFunction(
  {
    id: "fast-access-opened",
    name: "Fast access: app opened",
    triggers: appEvent("app/fast-access.opened"),
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, source, action, sentAt } = event.data;
      logger.info("App opened from fast access", {
        installId,
        source,
        action,
        at: sentAt,
      });
      return { installId, source, action, at: sentAt };
    });
  },
);

export const fastAccessFunctions = [fastAccessOpened];
