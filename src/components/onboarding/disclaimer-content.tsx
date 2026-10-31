import { useTranslation } from "react-i18next";
import { Platform, Pressable, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "@/components/ui/app-text";
import { ShieldIcon } from "@/components/ui/icons";
import { SlideToConfirm } from "@/components/ui/slide-to-confirm";
import { primaryServiceEntry } from "@/lib/emergency";
import { EMERGENCY_LABEL_KEYS } from "@/lib/emergency-presentation";
import { useEmergencyInfo } from "@/lib/region/detect";
import { usePalette } from "@/theme/use-palette";

/**
 * The disclaimer, as a bottom sheet's content: what the app is and isn't,
 * and a slide to accept. Shown at the end of onboarding, before a capture
 * made from a shortcut during onboarding is saved, and alone when its text
 * changes (src/lib/disclaimer.ts).
 */
export function DisclaimerContent({
  title,
  intro,
  onConfirm,
  secondary,
}: {
  title: string;
  /** A line above the points, e.g. why it's shown again. */
  intro?: string;
  onConfirm: () => void;
  /** A way out without accepting, when there is one. */
  secondary?: { label: string; onPress: () => void };
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const insets = useSafeAreaInsets();
  // The first service number for where the device is (police in Morocco).
  const firstContact = primaryServiceEntry(useEmergencyInfo().entries);

  const points = [
    t("onboarding.guide.notLegalAdvice"),
    t("onboarding.guide.notEmergency", {
      number: firstContact.number,
      service: t(EMERGENCY_LABEL_KEYS[firstContact.label]),
    }),
    t("onboarding.guide.privacy"),
    t("onboarding.guide.processing"),
  ];

  return (
    // Android shows form sheets in their own window, so gestures need their own root here.
    // An explicit style: its default is flex: 1, which breaks fitToContents.
    <GestureHandlerRootView style={{ flexGrow: 0 }}>
      <View
        className="bg-sheet px-6 dark:bg-sheet-dark"
        style={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
      >
        {/* iOS draws a native grabber; Android doesn't, so draw one. */}
        {Platform.OS === "android" ? (
          <View className="mt-3 h-1 w-10 self-center rounded-full bg-control dark:bg-control-dark" />
        ) : null}

        <View className="mt-7 h-12 w-12 items-center justify-center rounded-full bg-select dark:bg-select-dark">
          <ShieldIcon size={24} color={palette.electric} />
        </View>

        <AppText
          weight="extrabold"
          accessibilityRole="header"
          className="mt-4 text-[26px] leading-[32px] text-ink dark:text-ink-dark"
          style={{ textAlign: "left", letterSpacing: -0.4 }}
        >
          {title}
        </AppText>

        {intro ? (
          <AppText
            className="mt-2 text-[16px] leading-[23px] text-muted dark:text-muted-dark"
            style={{ textAlign: "left" }}
          >
            {intro}
          </AppText>
        ) : null}

        <View className="mt-4 gap-3.5">
          {points.map((point) => (
            <View key={point} className="flex-row gap-3">
              {/* Bullet, centred on the first line of text. */}
              <View className="mt-[9px] h-1.5 w-1.5 rounded-full bg-electric dark:bg-electric-dark" />
              <AppText
                className="flex-1 text-[16px] leading-[23px] text-ink dark:text-ink-dark"
                style={{ textAlign: "left" }}
              >
                {point}
              </AppText>
            </View>
          ))}
        </View>

        <View className="mt-7">
          <SlideToConfirm
            label={t("onboarding.guide.accept")}
            hint={t("onboarding.guide.slideHint")}
            accessibilityHint={t("onboarding.guide.acceptA11yHint")}
            onConfirm={onConfirm}
          />
        </View>

        {secondary ? (
          <Pressable
            accessibilityRole="button"
            onPress={secondary.onPress}
            className="mt-3 h-11 items-center justify-center active:opacity-60"
          >
            <AppText
              weight="semibold"
              className="text-[16px] text-muted dark:text-muted-dark"
            >
              {secondary.label}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </GestureHandlerRootView>
  );
}
