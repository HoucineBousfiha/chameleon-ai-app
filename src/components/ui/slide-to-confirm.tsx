import { useCallback, useState } from "react";
import { View, type LayoutChangeEvent } from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { AppText } from "@/components/ui/app-text";
import { ArrowForwardIcon, CheckIcon } from "@/components/ui/icons";
import { useLanguage } from "@/i18n";
import { usePalette } from "@/theme/use-palette";

const TRACK_HEIGHT = 64;
const PAD = 6;
const KNOB = TRACK_HEIGHT - 2 * PAD;
// Releasing past this share of the track confirms; anything less springs back.
const CONFIRM_AT = 0.85;
// Let the check mark show before moving on.
const CONFIRM_DELAY = 350;

type SlideToConfirmProps = {
  label: string;
  /** Small line under the label, e.g. "Slide to confirm". */
  hint: string;
  /** Screen readers can't drag: they double-tap instead, and hear this. */
  accessibilityHint: string;
  onConfirm: () => void;
  /** "danger": red, for destructive actions (delete account). */
  tone?: "primary" | "danger";
};

/**
 * A deliberate confirmation: drag the knob to the end of the track. It slides
 * toward the reading end (right in LTR, left in RTL).
 */
export function SlideToConfirm({
  tone = "primary",
  label,
  hint,
  accessibilityHint,
  onConfirm,
}: SlideToConfirmProps) {
  const { palette } = usePalette();
  const accent = tone === "danger" ? palette.danger : palette.electric;
  const { rtl } = useLanguage();
  const [confirmed, setConfirmed] = useState(false);

  // Distance the knob can travel, in the reading direction.
  const travel = useSharedValue(0);
  const offset = useSharedValue(0);
  const direction = rtl ? -1 : 1;

  const confirm = useCallback(() => {
    if (confirmed) return;
    setConfirmed(true);
    offset.set(withTiming(travel.get(), { duration: 150 }));
    setTimeout(onConfirm, CONFIRM_DELAY);
  }, [confirmed, offset, travel, onConfirm]);

  const pan = usePanGesture({
    enabled: !confirmed,
    activeOffsetX: [-6, 6],
    failOffsetY: [-14, 14],
    onUpdate: (event) => {
      "worklet";
      const max = travel.get();
      offset.set(Math.min(max, Math.max(0, direction * event.translationX)));
    },
    onFinalize: () => {
      "worklet";
      const max = travel.get();
      if (max > 0 && offset.get() >= max * CONFIRM_AT) {
        scheduleOnRN(confirm);
      } else {
        offset.set(withSpring(0, { damping: 18, stiffness: 220 }));
      }
    },
  });

  const onLayout = (event: LayoutChangeEvent) => {
    travel.set(Math.max(0, event.nativeEvent.layout.width - KNOB - 2 * PAD));
  };

  // Transforms are physical, so flip the sign in RTL.
  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: direction * offset.get() }],
  }));
  // A soft trail behind the knob shows how far it has come.
  const trailStyle = useAnimatedStyle(() => ({
    width: KNOB + offset.get(),
  }));
  const labelStyle = useAnimatedStyle(() => {
    const max = travel.get();
    const p = max > 0 ? offset.get() / max : 0;
    return { opacity: Math.max(0, 1 - p * 1.6) };
  });

  return (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: confirmed }}
      accessibilityActions={[{ name: "activate" }]}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === "activate") confirm();
      }}
      onLayout={onLayout}
      className={`justify-center overflow-hidden rounded-full ${
        tone === "danger"
          ? "bg-danger dark:bg-danger-dark"
          : "bg-electric dark:bg-electric-dark"
      }`}
      style={{ height: TRACK_HEIGHT }}
    >
      <Animated.View
        style={[
          {
            position: "absolute",
            borderRadius: 999,
            top: PAD,
            bottom: PAD,
            start: PAD,
            backgroundColor: palette.onElectric,
            opacity: 0.18,
          },
          trailStyle,
        ]}
      />

      <Animated.View
        style={[
          { alignItems: "center", paddingHorizontal: KNOB + PAD * 2 },
          labelStyle,
        ]}
      >
        <AppText
          weight="semibold"
          numberOfLines={1}
          className="text-[17px] leading-[22px] text-on-electric dark:text-on-electric-dark"
        >
          {label}
        </AppText>
        <AppText
          weight="medium"
          numberOfLines={1}
          className="text-[13px] leading-[18px] text-on-electric dark:text-on-electric-dark"
          style={{ opacity: 0.8 }}
        >
          {hint}
        </AppText>
      </Animated.View>

      <GestureDetector gesture={pan}>
        <Animated.View
          style={[
            {
              position: "absolute",
              alignItems: "center",
              justifyContent: "center",
              borderRadius: 999,
              start: PAD,
              width: KNOB,
              height: KNOB,
              backgroundColor: palette.onElectric,
              boxShadow: "0 4px 12px rgba(2, 20, 80, 0.25)",
            },
            knobStyle,
          ]}
        >
          {confirmed ? (
            <CheckIcon size={22} color={accent} />
          ) : (
            <ArrowForwardIcon size={22} color={accent} rtl={rtl} />
          )}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
