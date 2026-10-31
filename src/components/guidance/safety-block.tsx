import { SymbolView } from "expo-symbols";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { EmergencyStrip } from "@/components/emergency/emergency-strip";
import { AppText } from "@/components/ui/app-text";
import { useLanguage } from "@/i18n";
import type { EmergencyScreen } from "@/lib/events/catalog";
import type { Safety } from "@/lib/guidance/model";
import { usePalette } from "@/theme/use-palette";

/**
 * Safety before anything else (Step 6). Decided by rules on this device
 * from the report's own words, so it shows at once, with no AI, account
 * tier or network needed beyond the report itself. The numbers are for
 * where the device is now: that's who comes in an emergency.
 *
 * check: a calm question with the numbers; "No one is in danger" folds it
 * for this visit. urgent: the numbers first, with what not to do. none: a
 * quiet line and the numbers at the end of the screen (QuietEmergency).
 */
export function SafetyBlock({
  safety,
  screen = "guidance",
}: {
  safety: Safety;
  /** Where the emergency numbers are shown (for the call event). */
  screen?: EmergencyScreen;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  const [cleared, setCleared] = useState(false);

  if (safety.level === "none" || (safety.level === "check" && cleared)) {
    return null;
  }
  const urgent = safety.level === "urgent";
  const signals = safety.signals.map((s) => t(`guidance.safety.signals.${s}`));

  return (
    <View
      className={`mt-2 gap-3 rounded-[20px] border px-4 py-4 ${
        urgent
          ? "border-danger bg-sheet dark:border-danger-dark dark:bg-sheet-dark"
          : "border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark"
      }`}
    >
      <View className="flex-row items-start gap-3">
        <SymbolView
          name={
            urgent
              ? { ios: "exclamationmark.triangle.fill", android: "warning" }
              : { ios: "heart.text.square.fill", android: "health_and_safety" }
          }
          size={22}
          tintColor={urgent ? palette.danger : palette.electric}
        />
        <View className="flex-1 gap-1">
          <AppText
            weight="bold"
            accessibilityRole="header"
            className="text-[17px] leading-[23px] text-ink dark:text-ink-dark"
            style={{ textAlign: "left" }}
          >
            {urgent ? t("guidance.safety.urgentTitle") : t("guidance.safety.checkTitle")}
          </AppText>
          <AppText
            className="text-[14px] leading-[20px] text-muted dark:text-muted-dark"
            style={{ textAlign: "left" }}
          >
            {urgent && signals.length
              ? t("guidance.safety.urgentBody", {
                  // Hermes has no Intl.ListFormat.
                  signals: signals.join(rtl ? "، " : ", "),
                })
              : t("guidance.safety.checkBody")}
          </AppText>
        </View>
      </View>

      <EmergencyStrip screen={screen} />

      {urgent ? (
        <View className="gap-1.5">
          {(["safePlace", "noConfront", "noReturn"] as const).map((tip) => (
            <View key={tip} className="flex-row gap-2.5">
              <AppText className="text-[14px] text-muted dark:text-muted-dark">•</AppText>
              <AppText
                className="flex-1 text-[14px] leading-[20px] text-ink dark:text-ink-dark"
                style={{ textAlign: "left" }}
              >
                {t(`guidance.safety.tips.${tip}`)}
              </AppText>
            </View>
          ))}
        </View>
      ) : (
        <Pressable
          accessibilityRole="button"
          onPress={() => setCleared(true)}
          className="h-11 items-center justify-center rounded-full border border-line active:bg-select dark:border-line-dark dark:active:bg-select-dark"
        >
          <AppText weight="semibold" className="text-[15px] text-ink dark:text-ink-dark">
            {t("guidance.safety.allClear")}
          </AppText>
        </Pressable>
      )}
    </View>
  );
}

/** The emergency numbers, quietly, at the end of the plan. */
export function QuietEmergency() {
  const { t } = useTranslation();
  return (
    <View className="mt-8 gap-2">
      <AppText
        className="text-[13px] text-muted dark:text-muted-dark"
        style={{ textAlign: "left" }}
      >
        {t("guidance.safety.quiet")}
      </AppText>
      <EmergencyStrip screen="guidance" />
    </View>
  );
}
