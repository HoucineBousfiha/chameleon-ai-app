import type { ReactNode } from "react";
import type { StyleProp, ViewStyle } from "react-native";
import Animated from "react-native-reanimated";

import { useIntroReveal } from "@/components/splash/intro";

/** Wraps a block of screen content so it rises in, in `slot` order, at the end of the Bloom intro. */
export function Reveal({
  slot,
  style,
  children,
}: {
  slot: number;
  /** Layout for the wrapper, e.g. flex: 1 when the block should fill space. */
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reveal = useIntroReveal(slot);
  return <Animated.View style={[style, reveal]}>{children}</Animated.View>;
}
