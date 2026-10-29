import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useTranslation } from "react-i18next";
import { Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "@/components/ui/app-text";
import { ChevronBackIcon } from "@/components/ui/icons";
import { useLanguage } from "@/i18n";
import { usePalette } from "@/theme/use-palette";

/**
 * In-screen header: a back chevron and the title beside it, at the reading
 * start (mirrors in RTL). Used instead of the native header where screens
 * need the app's own type and spacing.
 */
export function ScreenHeader({
  title,
  onBack,
  action,
}: {
  title: string;
  onBack: () => void;
  /** One icon button at the end of the header (e.g. Share). */
  action?: {
    icon: SymbolViewProps["name"];
    label: string;
    onPress: () => void;
  };
}) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const { palette } = usePalette();
  const { rtl } = useLanguage();

  return (
    <View
      style={{ paddingTop: insets.top + 8 }}
      className="flex-row items-center px-2 pb-3"
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("common.back")}
        hitSlop={8}
        onPress={onBack}
        className="h-11 w-11 items-center justify-center rounded-full active:bg-select dark:active:bg-select-dark"
      >
        <ChevronBackIcon size={24} color={palette.ink} rtl={rtl} />
      </Pressable>
      <AppText
        weight="extrabold"
        accessibilityRole="header"
        numberOfLines={1}
        className="ms-1 flex-1 text-[26px] leading-[32px] text-ink dark:text-ink-dark"
        style={{ textAlign: "left", letterSpacing: -0.4 }}
      >
        {title}
      </AppText>
      {action ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={action.label}
          hitSlop={8}
          onPress={action.onPress}
          className="h-11 w-11 items-center justify-center rounded-full active:bg-select dark:active:bg-select-dark"
        >
          <SymbolView name={action.icon} size={22} tintColor={palette.ink} />
        </Pressable>
      ) : null}
    </View>
  );
}
