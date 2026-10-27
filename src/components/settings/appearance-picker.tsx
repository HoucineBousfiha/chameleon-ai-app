import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { APPEARANCE_OPTIONS, type AppearanceSetting } from "@/theme/appearance";
import { usePalette } from "@/theme/use-palette";

const ICONS: Record<AppearanceSetting, SymbolViewProps["name"]> = {
  system: { ios: "circle.lefthalf.filled", android: "contrast" },
  light: { ios: "sun.max.fill", android: "light_mode" },
  dark: { ios: "moon.fill", android: "dark_mode" },
};

const LABEL_KEYS = {
  system: "settings.appearanceSystem",
  light: "settings.appearanceLight",
  dark: "settings.appearanceDark",
} as const;

/** Three-way System / Light / Dark selector, as one segmented control. */
export function AppearancePicker({
  value,
  onChange,
}: {
  value: AppearanceSetting;
  onChange: (value: AppearanceSetting) => void;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();

  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={t("settings.appearance")}
      className="flex-row gap-1 rounded-[14px] bg-canvas p-1 dark:bg-canvas-dark"
    >
      {APPEARANCE_OPTIONS.map((option) => {
        const selected = option === value;
        return (
          <Pressable
            key={option}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={t(LABEL_KEYS[option])}
            onPress={() => onChange(option)}
            className={`h-[52px] flex-1 items-center justify-center gap-1 rounded-[11px] ${
              selected
                ? "bg-electric dark:bg-electric-dark"
                : "active:bg-select dark:active:bg-select-dark"
            }`}
          >
            <SymbolView
              name={ICONS[option]}
              size={17}
              tintColor={selected ? palette.onElectric : palette.muted}
            />
            <AppText
              weight="semibold"
              numberOfLines={1}
              className={`text-[13px] ${
                selected
                  ? "text-on-electric dark:text-on-electric-dark"
                  : "text-muted dark:text-muted-dark"
              }`}
            >
              {t(LABEL_KEYS[option])}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
