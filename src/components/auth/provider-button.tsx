import type { ReactNode } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { usePalette } from "@/theme/use-palette";

/**
 * One "Continue with …" button (design/auth-screen-ui.png). `solid` is the
 * filled style used for Apple; the others are outlined.
 */
export function ProviderButton({
  label,
  icon,
  solid,
  busy,
  disabled,
  onPress,
}: {
  label: string;
  icon: ReactNode;
  solid?: boolean;
  busy?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const { palette } = usePalette();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      className={`h-[54px] flex-row items-center justify-center rounded-[14px] active:opacity-80 ${
        solid
          ? "bg-ink dark:bg-ink-dark"
          : "border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark"
      }`}
      style={disabled && !busy ? { opacity: 0.5 } : undefined}
    >
      {/* Same box for every provider mark, so they line up and read as one size. */}
      <View className="absolute start-5 h-6 w-6 items-center justify-center">
        {icon}
      </View>
      {busy ? (
        <ActivityIndicator color={solid ? palette.canvas : palette.electric} />
      ) : (
        <AppText
          weight="semibold"
          className={`text-[16px] ${
            solid
              ? "text-canvas dark:text-canvas-dark"
              : "text-ink dark:text-ink-dark"
          }`}
        >
          {label}
        </AppText>
      )}
    </Pressable>
  );
}
