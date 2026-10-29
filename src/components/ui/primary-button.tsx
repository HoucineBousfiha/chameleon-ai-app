import { Pressable } from "react-native";

import { AppText } from "@/components/ui/app-text";
import { Pulse } from "@/components/ui/skeleton";
import { ArrowForwardIcon } from "@/components/ui/icons";
import { useLanguage } from "@/i18n";
import { usePalette } from "@/theme/use-palette";

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  /** Adds a forward arrow after the label (mirrored in RTL). */
  forward?: boolean;
  disabled?: boolean;
  /** The action is running: disabled, and the label pulses (no spinner). */
  busy?: boolean;
  accessibilityHint?: string;
};

/** The main call to action: a full-width Electric Blue pill. */
export function PrimaryButton({
  label,
  onPress,
  forward,
  disabled,
  busy = false,
  accessibilityHint,
}: PrimaryButtonProps) {
  const { palette } = usePalette();
  const { rtl } = useLanguage();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || busy, busy }}
      disabled={disabled || busy}
      onPress={onPress}
      className="h-[50px] items-center justify-center rounded-full bg-electric active:opacity-80 dark:bg-electric-dark"
      style={disabled ? { opacity: 0.4 } : undefined}
    >
      <Pulse active={busy} className="flex-row items-center gap-2.5">
        <AppText
          weight="semibold"
          className="text-[18px] text-on-electric dark:text-on-electric-dark"
        >
          {label}
        </AppText>
        {forward ? (
          <ArrowForwardIcon color={palette.onElectric} rtl={rtl} />
        ) : null}
      </Pulse>
    </Pressable>
  );
}
