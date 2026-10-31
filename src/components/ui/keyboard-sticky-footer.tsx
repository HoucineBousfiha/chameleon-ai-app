import type { ReactNode } from "react";
import Animated, {
  useAnimatedKeyboard,
  useAnimatedStyle,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useReportFooterHeight } from "@/components/ui/keyboard-aware";

/**
 * A screen's bottom bar (main action) that rides on top of the keyboard:
 * typing an answer or a description never hides "Update report" or
 * "Analyze". It moves with the keyboard, frame by frame, and sits at the
 * bottom (above the home indicator) when the keyboard is closed.
 *
 * Reanimated's keyboard tracking works in today's builds; moving to
 * react-native-keyboard-controller (native, a new build) only changes this
 * file.
 */
export function KeyboardStickyFooter({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const keyboard = useAnimatedKeyboard();
  // The scroll view keeps the field being typed in above this bar.
  const reportHeight = useReportFooterHeight();
  // The home-indicator space is under the keyboard once it's open.
  const lift = useAnimatedStyle(() => ({
    transform: [{ translateY: -Math.max(0, keyboard.height.value - insets.bottom) }],
  }));

  return (
    <Animated.View
      className="absolute inset-x-0 bottom-0 border-t border-line bg-canvas px-4 pt-3 dark:border-line-dark dark:bg-canvas-dark"
      style={[{ paddingBottom: insets.bottom + 8 }, lift]}
      onLayout={(event) => reportHeight(event.nativeEvent.layout.height)}
    >
      {children}
    </Animated.View>
  );
}
