import { SymbolView } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import { AppText } from "@/components/ui/app-text";
import { usePalette } from "@/theme/use-palette";

const TIP_KEYS = [
  "record.tips.wide",
  "record.tips.plates",
  "record.tips.closeUp",
  "record.tips.documents",
  "record.tips.narrate",
  "record.tips.safety",
] as const;

/**
 * "What to film": short reminders for someone under stress, over the
 * camera (which keeps running, so nothing is missed). Tap anywhere to close.
 */
export function CaptureTips({
  top,
  onClose,
}: {
  /** Distance from the top of the screen. */
  top: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();

  return (
    <Animated.View
      entering={FadeIn.duration(160)}
      exiting={FadeOut.duration(120)}
      className="absolute inset-0 z-10"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("record.tips.close")}
        onPress={onClose}
        className="flex-1 bg-scrim px-4"
        style={{ paddingTop: top }}
      >
        <View
          accessibilityViewIsModal
          className="rounded-[22px] bg-sheet p-5 dark:bg-sheet-dark"
        >
          <View className="mb-3 flex-row items-center gap-2">
            <SymbolView
              name={{ ios: "lightbulb.fill", android: "lightbulb" }}
              size={18}
              tintColor={palette.electric}
            />
            <AppText
              weight="extrabold"
              accessibilityRole="header"
              className="flex-1 text-[18px] text-ink dark:text-ink-dark"
              style={{ textAlign: "left" }}
            >
              {t("record.tips.title")}
            </AppText>
            <SymbolView
              name={{ ios: "xmark.circle.fill", android: "cancel" }}
              size={22}
              tintColor={palette.muted}
            />
          </View>
          <View className="gap-2.5">
            {TIP_KEYS.map((key, i) => (
              <View key={key} className="flex-row gap-3">
                <View className="h-6 w-6 items-center justify-center rounded-full bg-select dark:bg-select-dark">
                  <AppText
                    weight="bold"
                    script="latin"
                    className="text-[12px] text-electric dark:text-electric-dark"
                  >
                    {i + 1}
                  </AppText>
                </View>
                <AppText
                  className="flex-1 text-[15px] leading-[21px] text-ink dark:text-ink-dark"
                  style={{ textAlign: "left" }}
                >
                  {t(key)}
                </AppText>
              </View>
            ))}
          </View>
        </View>
      </Pressable>
    </Animated.View>
  );
}
