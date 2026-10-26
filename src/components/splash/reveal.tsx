import type { ReactNode } from "react";
import Animated from "react-native-reanimated";

import { useIntroReveal } from "@/components/splash/intro";

/** Wraps a block of screen content so it rises in, in `slot` order, at the end of the Bloom intro. */
export function Reveal({
  slot,
  children,
}: {
  slot: number;
  children: ReactNode;
}) {
  const style = useIntroReveal(slot);
  return <Animated.View style={style}>{children}</Animated.View>;
}
