import { SymbolView, type SymbolViewProps } from "expo-symbols";
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { ChevronForwardIcon } from "@/components/ui/icons";
import { Pulse } from "@/components/ui/skeleton";
import { useLanguage } from "@/i18n";
import { usePalette } from "@/theme/use-palette";

type SettingsRowProps = {
  /** SF Symbol on iOS, Material Symbol on Android. */
  icon: SymbolViewProps["name"];
  label: string;
  /** Current value, shown muted before the chevron (e.g. the language). */
  value?: string;
  /** Overrides the value + chevron (e.g. a switch). */
  trailing?: ReactNode;
  /** Red label and icon, for destructive actions. */
  destructive?: boolean;
  onPress?: () => void;
  /** The row's action is running: disabled, and its content pulses. */
  busy?: boolean;
};

export function SettingsRow({
  icon,
  label,
  value,
  trailing,
  destructive,
  onPress,
  busy = false,
}: SettingsRowProps) {
  const { palette } = usePalette();
  const { rtl } = useLanguage();
  const tint = destructive ? palette.danger : palette.electric;

  const content = (
    <>
      <View
        className={`h-8 w-8 items-center justify-center rounded-[9px] ${
          destructive ? "" : "bg-select dark:bg-select-dark"
        }`}
      >
        <SymbolView name={icon} size={18} tintColor={tint} />
      </View>
      <AppText
        weight="medium"
        numberOfLines={1}
        className={`ms-3 flex-1 text-[16px] ${
          destructive
            ? "text-danger dark:text-danger-dark"
            : "text-ink dark:text-ink-dark"
        }`}
        style={{ textAlign: "left" }}
      >
        {label}
      </AppText>
      {trailing ?? (
        <View className="flex-row items-center gap-1.5">
          {value ? (
            <AppText
              numberOfLines={1}
              className="max-w-[140px] text-[15px] text-muted dark:text-muted-dark"
            >
              {value}
            </AppText>
          ) : null}
          {onPress && !destructive ? (
            <ChevronForwardIcon size={16} color={palette.muted} rtl={rtl} />
          ) : null}
        </View>
      )}
    </>
  );

  if (!onPress) {
    return (
      <View className="min-h-[54px] flex-row items-center px-4">{content}</View>
    );
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${label}, ${value}` : label}
      accessibilityState={{ busy, disabled: busy }}
      disabled={busy}
      onPress={onPress}
      className="min-h-[54px] flex-row items-center px-4 active:bg-select dark:active:bg-select-dark"
    >
      <Pulse active={busy} className="flex-1 flex-row items-center">
        {content}
      </Pulse>
    </Pressable>
  );
}
