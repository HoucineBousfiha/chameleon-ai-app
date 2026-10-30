import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { View, type HostInstance, type ViewProps } from "react-native";
import Animated, {
  Easing,
  interpolate,
  useAnimatedReaction,
  useAnimatedStyle,
  useDerivedValue,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { useLanguage } from "@/i18n";
import { usePalette } from "@/theme/use-palette";

// The engine of the demo story: a clock per scene (ms since the scene
// started), tap targets measured on the mock screen, and a finger that moves
// between them and taps. Scenes read the clock to change state at set times,
// so the whole story is a script, and it replays identically.

type Point = { x: number; y: number };

type StoryContextValue = {
  /** Milliseconds since the current scene started. */
  t: SharedValue<number>;
  /** Centre of each registered tap target, in mock-screen points. */
  targets: SharedValue<Record<string, Point>>;
  /** The mock screen's root, that targets measure themselves against. */
  root: RefObject<HostInstance | null>;
};

const StoryContext = createContext<StoryContextValue | null>(null);

export function useStory() {
  const value = useContext(StoryContext);
  if (!value) throw new Error("useStory outside a <StoryProvider>");
  return value;
}

export function StoryProvider({
  t,
  root,
  children,
}: {
  t: SharedValue<number>;
  root: RefObject<HostInstance | null>;
  children: ReactNode;
}) {
  const targets = useSharedValue<Record<string, Point>>({});
  return (
    <StoryContext.Provider value={{ t, targets, root }}>
      {children}
    </StoryContext.Provider>
  );
}

/** True once the scene clock passes `at` (ms). Re-renders only when it flips. */
export function useBeat(at: number) {
  const { t } = useStory();
  const [reached, setReached] = useState(() => t.get() >= at);
  useAnimatedReaction(
    () => t.get() >= at,
    (now, before) => {
      if (now !== before) scheduleOnRN(setReached, now);
    },
  );
  return reached;
}

/** How many of `beats` (ms, ascending) the clock has passed. */
export function useBeatCount(beats: readonly number[]) {
  const { t } = useStory();
  const count = (now: number) => {
    "worklet";
    let n = 0;
    for (const at of beats) if (now >= at) n++;
    return n;
  };
  const [value, setValue] = useState(() => count(t.get()));
  useAnimatedReaction(
    () => count(t.get()),
    (now, before) => {
      if (now !== before) scheduleOnRN(setValue, now);
    },
  );
  return value;
}

/** 0 → 1 between `from` and `to` (ms), eased; for animated styles. */
export function useProgress(from: number, to: number) {
  const { t } = useStory();
  return useDerivedValue(() => {
    const p = Math.min(1, Math.max(0, (t.get() - from) / (to - from)));
    return Easing.inOut(Easing.cubic)(p);
  });
}

/** Fades and lifts its children in at `at` (ms). */
export function Appear({
  at,
  children,
  className,
  style,
}: {
  at: number;
  children: ReactNode;
  className?: string;
  style?: ViewProps["style"];
}) {
  const p = useProgress(at, at + 350);
  const animated = useAnimatedStyle(() => ({
    opacity: p.get(),
    transform: [{ translateY: (1 - p.get()) * 10 }],
  }));
  return (
    <Animated.View className={className} style={[style, animated]}>
      {children}
    </Animated.View>
  );
}

/**
 * Something the finger can tap: registers a point under `id`. By default its
 * centre; `point` is measured from the top corner at the reading start
 * (mirrored in RTL), and `offset` nudges the result.
 */
export function Target({
  id,
  point,
  offset,
  children,
  className,
  style,
}: {
  id: string;
  point?: Point;
  offset?: Point;
  children: ReactNode;
  className?: string;
  style?: ViewProps["style"];
}) {
  const { targets, root } = useStory();
  const { rtl } = useLanguage();
  const ref = useRef<HostInstance>(null);

  const measure = () => {
    const node = ref.current;
    const base = root.current;
    if (!node || !base) return;
    node.measureLayout(base, (x, y, width, height) => {
      const px = point
        ? rtl
          ? x + width - point.x
          : x + point.x
        : x + width / 2;
      const py = point ? y + point.y : y + height / 2;
      targets.set({
        ...targets.get(),
        [id]: { x: px + (offset?.x ?? 0), y: py + (offset?.y ?? 0) },
      });
    });
  };

  return (
    <View ref={ref} onLayout={measure} className={className} style={style}>
      {children}
    </View>
  );
}

export type FingerMove = {
  /** When the finger arrives (ms). */
  at: number;
  /** Target id to move to. */
  to: string;
  /** Tap on arrival. */
  tap?: boolean;
};

const MOVE_MS = 520;
const PRESS_MS = 240;
const RIPPLE_MS = 520;
const SIZE = 46;

/**
 * The demo's finger: appears just before its first move, glides between
 * targets, and taps with a press and a ripple. Hidden after `hideAt`.
 */
export function Finger({
  moves,
  hideAt,
}: {
  moves: readonly FingerMove[];
  hideAt: number;
}) {
  const { t, targets } = useStory();
  const { palette } = usePalette();

  const state = useDerivedValue(() => {
    const now = t.get();
    const all = targets.get();
    const first = moves[0];
    const start = all[first?.to ?? ""];
    if (!first || !start)
      return { x: 0, y: 0, opacity: 0, press: 0, ripple: -1 };

    let x = start.x;
    let y = start.y + 60;
    let lastTap = -1;
    for (let i = 0; i < moves.length; i++) {
      const move = moves[i];
      const point = all[move.to];
      if (!point) continue;
      const begin = move.at - MOVE_MS;
      if (now >= move.at) {
        x = point.x;
        y = point.y;
        if (move.tap) lastTap = move.at;
      } else if (now > begin) {
        const p = Easing.inOut(Easing.cubic)((now - begin) / MOVE_MS);
        x = x + (point.x - x) * p;
        y = y + (point.y - y) * p;
      }
    }
    const appear = interpolate(
      now,
      [first.at - MOVE_MS - 250, first.at - MOVE_MS + 100],
      [0, 1],
      "clamp",
    );
    const leave = interpolate(now, [hideAt, hideAt + 250], [1, 0], "clamp");
    const sinceTap = lastTap >= 0 ? now - lastTap : -1;
    const press =
      sinceTap >= 0 && sinceTap < PRESS_MS
        ? Math.sin((sinceTap / PRESS_MS) * Math.PI)
        : 0;
    const ripple =
      sinceTap >= 0 && sinceTap < RIPPLE_MS ? sinceTap / RIPPLE_MS : -1;
    return { x, y, opacity: Math.min(appear, leave), press, ripple };
  });

  const finger = useAnimatedStyle(() => {
    const s = state.get();
    return {
      opacity: s.opacity,
      transform: [
        { translateX: s.x - SIZE / 2 },
        { translateY: s.y - SIZE / 2 },
        { scale: 1 - 0.18 * s.press },
      ],
    };
  });
  const ripple = useAnimatedStyle(() => {
    const s = state.get();
    return {
      opacity: s.ripple < 0 ? 0 : (1 - s.ripple) * 0.6 * s.opacity,
      transform: [
        { translateX: s.x - SIZE / 2 },
        { translateY: s.y - SIZE / 2 },
        { scale: s.ripple < 0 ? 1 : 1 + s.ripple * 1.4 },
      ],
    };
  });

  const disc = {
    position: "absolute" as const,
    left: 0,
    top: 0,
    width: SIZE,
    height: SIZE,
    borderRadius: SIZE / 2,
  };

  return (
    <>
      <Animated.View
        pointerEvents="none"
        style={[
          disc,
          { borderWidth: 3, borderColor: palette.electric },
          ripple,
        ]}
      />
      <Animated.View
        pointerEvents="none"
        style={[
          disc,
          { borderWidth: 3, borderColor: palette.onElectric },
          finger,
        ]}
      >
        <View
          style={{
            flex: 1,
            borderRadius: SIZE / 2,
            backgroundColor: palette.electric,
            opacity: 0.4,
          }}
        />
      </Animated.View>
    </>
  );
}
