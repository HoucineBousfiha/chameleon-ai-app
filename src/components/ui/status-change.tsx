import { useEffect, useState, type ReactNode } from "react";
import { View, type ViewStyle } from "react-native";
import Animated, {
  FadeIn,
  LinearTransition,
  useReducedMotion,
} from "react-native-reanimated";

import { Skeleton } from "@/components/ui/skeleton";

// A status that changes in front of the person (Requested → Report ready,
// Preparing → Ready, a step turning done) never just jumps. For a moment
// the element becomes a skeleton of its exact size and shape, then the new
// version fades in and the space around it eases to its new size: the eye
// is drawn to what changed, and nothing else moves abruptly. A whole screen
// switching (preparing → report) uses its own skeleton as `placeholder`.
//
// The first value shows as is. null means "not known yet" (still loading,
// already drawn as a skeleton): the first real value then only fades in,
// with no extra wait. Under Reduce Motion the new value simply replaces
// the old one.

/** How long the placeholder stays before the new value appears. */
export const SETTLE_MS = 450;
const FADE_MS = 220;

type Size = { width: number; height: number };

export function StatusChange({
  value,
  radius = 999,
  placeholder,
  children,
  className,
  style,
}: {
  /** What the content shows (a status, a key): a change triggers it. */
  value: string | number | boolean | null | undefined;
  /** The placeholder's corners: the element's own radius (pill by default). */
  radius?: number;
  /** A layout-shaped skeleton instead of one block (whole screens). */
  placeholder?: ReactNode;
  children: ReactNode;
  className?: string;
  style?: ViewStyle;
}) {
  const reduceMotion = useReducedMotion();
  const [seen, setSeen] = useState(value);
  const [changes, setChanges] = useState(0);
  const [settling, setSettling] = useState(false);
  const [size, setSize] = useState<Size | null>(null);

  // A new value: remembered during render (no extra pass), and a moment of
  // placeholder unless motion is reduced or the size isn't known yet.
  if (seen !== value) {
    setSeen(value);
    setChanges((n) => n + 1);
    const known = seen !== null && seen !== undefined;
    // Nothing was shown before (an empty slot): the new content just fades in.
    if (known && !reduceMotion && size && size.height > 0) setSettling(true);
  }

  useEffect(() => {
    if (!settling) return;
    const timer = setTimeout(() => setSettling(false), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [settling, seen]);

  return (
    <Animated.View
      className={className}
      style={style}
      layout={reduceMotion ? undefined : LinearTransition.duration(FADE_MS)}
    >
      {settling && size ? (
        <View
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          {placeholder ?? (
            <Skeleton width={size.width} height={size.height} radius={radius} />
          )}
        </View>
      ) : (
        <Animated.View
          // A new key after each change: the new value fades in.
          key={changes}
          entering={
            changes > 0 && !reduceMotion ? FadeIn.duration(FADE_MS) : undefined
          }
          onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (!size || size.width !== width || size.height !== height) {
              setSize({ width, height });
            }
          }}
        >
          {children}
        </Animated.View>
      )}
    </Animated.View>
  );
}
