import type { AppLanguage } from "@/i18n/languages";
import { track } from "@/lib/events/track";
import type { AppearanceSetting } from "@/theme/appearance";

// Settings changes, as Inngest events. Only sent when the value really changes.

export function trackLanguageChanged(from: AppLanguage, to: AppLanguage) {
  if (from !== to) track("app/settings.language-changed", { from, to });
}

export function trackAppearanceChanged(
  from: AppearanceSetting,
  to: AppearanceSetting,
) {
  if (from !== to) track("app/settings.appearance-changed", { from, to });
}
