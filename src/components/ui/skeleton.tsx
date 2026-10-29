import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { View, type DimensionValue, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";

// Loading placeholders (AGENTS.md rule 7). The app never shows a spinner:
// while data loads, a screen draws skeletons in the shape of what's coming
// (same sizes, radii and layout), and a busy button keeps its content and
// gently pulses. Colours are theme tokens, so light and dark both work; the
// pulse stops when the system asks for reduced motion.

const PULSE_MS = 900;

/** 1 → 0.45 → 1, forever (static under reduced motion). */
function usePulseStyle(active = true) {
  const reduceMotion = useReducedMotion();
  const opacity = useSharedValue(1);
  const running = active && !reduceMotion;

  useEffect(() => {
    if (!running) {
      cancelAnimation(opacity);
      opacity.set(active ? 0.7 : 1);
      return;
    }
    opacity.set(
      withRepeat(
        withTiming(0.45, {
          duration: PULSE_MS,
          easing: Easing.inOut(Easing.ease),
        }),
        -1,
        true,
      ),
    );
    return () => cancelAnimation(opacity);
  }, [active, opacity, running]);

  return useAnimatedStyle(() => ({ opacity: opacity.get() }));
}

/** One placeholder block. Give it the size and radius of the real element. */
export function Skeleton({
  width = "100%",
  height,
  radius = 8,
  style,
}: {
  width?: DimensionValue;
  height: number;
  radius?: number;
  style?: ViewStyle;
}) {
  const pulse = usePulseStyle();
  return (
    <Animated.View
      className="bg-control dark:bg-control-dark"
      style={[{ width, height, borderRadius: radius }, style, pulse]}
    />
  );
}

/** Lines of text: full width, the last one shorter. */
export function SkeletonText({
  lines = 1,
  lineHeight = 14,
  gap = 8,
  lastWidth = "60%",
}: {
  lines?: number;
  lineHeight?: number;
  gap?: number;
  lastWidth?: DimensionValue;
}) {
  return (
    <View style={{ gap }}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton
          key={i}
          height={lineHeight}
          radius={lineHeight / 2}
          width={i === lines - 1 && lines > 1 ? lastWidth : "100%"}
        />
      ))}
    </View>
  );
}

/**
 * Wraps a whole skeleton layout: screen readers hear "Loading" once
 * instead of every placeholder block.
 */
export function SkeletonScreen({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={t("common.loading")}
      accessibilityState={{ busy: true }}
    >
      <View importantForAccessibility="no-hide-descendants">{children}</View>
    </View>
  );
}

/**
 * Busy content (a button's label and icon while its action runs): stays in
 * place and pulses, instead of being swapped for a spinner.
 */
export function Pulse({
  active,
  children,
  className,
}: {
  active: boolean;
  children: ReactNode;
  className?: string;
}) {
  const pulse = usePulseStyle(active);
  return (
    <Animated.View className={className} style={pulse}>
      {children}
    </Animated.View>
  );
}
