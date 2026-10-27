// One Inngest function per Settings change. They log for now; with the
// database (PLAN.md Phase 2) a signed-in user's preferences are saved too.

import { appEvent, inngest } from "@/server/inngest/client";

export const settingsLanguageChanged = inngest.createFunction(
  {
    id: "settings-language-changed",
    name: "Settings: language changed",
    triggers: appEvent("app/settings.language-changed"),
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, from, to } = event.data;
      logger.info("Language changed in Settings", { installId, from, to });
      return { installId, from, to };
    });
  },
);

export const settingsAppearanceChanged = inngest.createFunction(
  {
    id: "settings-appearance-changed",
    name: "Settings: appearance changed",
    triggers: appEvent("app/settings.appearance-changed"),
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, from, to } = event.data;
      logger.info("Appearance changed in Settings", { installId, from, to });
      return { installId, from, to };
    });
  },
);

export const settingsFunctions = [
  settingsLanguageChanged,
  settingsAppearanceChanged,
];
