import { Pressable, View } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { ArrowForwardIcon } from "@/components/ui/icons";
import { useLanguage } from "@/i18n";
import { usePalette } from "@/theme/use-palette";

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  /** Adds a forward arrow after the label (mirrored in RTL). */
  forward?: boolean;
  disabled?: boolean;
  accessibilityHint?: string;
};

/** The main call to action: a full-width Electric Blue pill. */
export function PrimaryButton({
  label,
  onPress,
  forward,
  disabled,
  accessibilityHint,
}: PrimaryButtonProps) {
  const { palette } = usePalette();
  const { rtl } = useLanguage();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      className="h-[50px] items-center justify-center rounded-full bg-electric active:opacity-80 dark:bg-electric-dark"
      style={disabled ? { opacity: 0.4 } : undefined}
    >
      <View className="flex-row items-center gap-2.5">
        <AppText
          weight="semibold"
          className="text-[18px] text-on-electric dark:text-on-electric-dark"
        >
          {label}
        </AppText>
        {forward ? (
          <ArrowForwardIcon color={palette.onElectric} rtl={rtl} />
        ) : null}
      </View>
    </Pressable>
  );
}
