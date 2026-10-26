import * as SplashScreen from "expo-splash-screen";
import { useEffect, useState } from "react";
import { StyleSheet, useColorScheme, useWindowDimensions, View } from "react-native";
import Animated, {
  Easing,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import Svg, { Path } from "react-native-svg";

import {
  MARK_EYE,
  MARK_FACETS,
  MARK_PUPIL_RADIUS,
  MARK_VIEWBOX,
} from "@/components/brand/chameleon-mark";
import { useSplash, type SplashTarget } from "@/components/splash/splash-target";
import { dark, light } from "@/theme/brand-palette";

// "Six into one": the six facets (one per incident type) fold into the eye,
// and the pupil flies to the Home Record button. Prototype and timings:
// design/splash/splash-concepts.html.

// The native splash draws the mark at this size (app.json imageWidth 200, and
// the mark fills 90% of splash-icon.png), so the hand-off is invisible.
const MARK_SIZE = 180;
const SCALE = MARK_SIZE / MARK_VIEWBOX;
const PUPIL_SIZE = MARK_PUPIL_RADIUS * 2 * SCALE;
const PUPIL_SWELL = 0.18;
// Circles are drawn at this size and scaled, so they animate on transforms only.
const CIRCLE_BASE = 200;
// Used when no screen registered a target with useSplashTarget().
const FALLBACK_TARGET_SIZE = 140;

const SOFT = Easing.bezier(0.65, 0, 0.35, 1);
const FOLD = Easing.bezier(0.55, 0, 0.75, 0.1);
const RIPPLE = Easing.bezier(0.2, 0.6, 0.3, 1);

const T = {
  fold: 250,
  foldStagger: 50,
  foldDuration: 520,
  swell: 280,
  swellDuration: 700,
  travel: 1000,
  travelDuration: 700,
  background: 1100,
  backgroundDuration: 500,
  ripple: 900,
  fallbackFade: 300,
  reducedFade: 250,
};

function Facet({ d, color, delay, started }: { d: string; color: string; delay: number; started: boolean }) {
  const progress = useSharedValue(0);

  useEffect(() => {
    if (started) {
      progress.set(withDelay(delay, withTiming(1, { duration: T.foldDuration, easing: FOLD })));
    }
  }, [started, delay, progress]);

  const style = useAnimatedStyle(() => {
    const p = progress.get();
    return {
      opacity: 1 - p,
      transform: [{ rotate: `${-35 * p}deg` }, { scale: Math.max(1 - p, 0.001) }],
    };
  });

  return (
    <Animated.View style={[styles.facet, style]}>
      <Svg width={MARK_SIZE} height={MARK_SIZE} viewBox={`0 0 ${MARK_VIEWBOX} ${MARK_VIEWBOX}`}>
        <Path d={d} fill={color} />
      </Svg>
    </Animated.View>
  );
}

export function AnimatedSplash({ onFinish }: { onFinish: () => void }) {
  const palette = useColorScheme() === "dark" ? dark : light;
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const { getTarget, markSplashDone } = useSplash();
  const [started, setStarted] = useState(false);

  const markLeft = (width - MARK_SIZE) / 2;
  const markTop = (height - MARK_SIZE) / 2;
  const pupilX = markLeft + MARK_EYE.x * SCALE;
  const pupilY = markTop + MARK_EYE.y * SCALE;

  const overlay = useSharedValue(1);
  const background = useSharedValue(1);
  const swell = useSharedValue(0);
  const travel = useSharedValue(0);
  const orb = useSharedValue(1);
  const ripple = useSharedValue(0);
  const target = useSharedValue<SplashTarget>({ cx: pupilX, cy: pupilY, size: PUPIL_SIZE });

  useEffect(() => {
    if (!started) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const at = (ms: number, run: () => void) => timers.push(setTimeout(run, ms));

    if (reduceMotion) {
      markSplashDone();
      overlay.set(withTiming(0, { duration: T.reducedFade }));
      at(T.reducedFade, onFinish);
      return () => timers.forEach(clearTimeout);
    }

    const landedAt = T.travel + T.travelDuration;
    let onTarget = false;

    swell.set(withDelay(T.swell, withTiming(1, { duration: T.swellDuration, easing: SOFT })));
    background.set(withDelay(T.background, withTiming(0, { duration: T.backgroundDuration })));

    at(T.travel, () => {
      const landing = getTarget();
      onTarget = landing !== null;
      target.set(landing ?? { cx: width / 2, cy: height / 2, size: FALLBACK_TARGET_SIZE });
      travel.set(withTiming(1, { duration: T.travelDuration, easing: SOFT }));
    });

    at(landedAt, () => {
      markSplashDone();
      if (onTarget) {
        // The real button is underneath now, so swap instantly and pulse once.
        orb.set(0);
        ripple.set(withTiming(1, { duration: T.ripple, easing: RIPPLE }));
      } else {
        orb.set(withTiming(0, { duration: T.fallbackFade }));
      }
    });

    at(landedAt + T.ripple, onFinish);

    return () => timers.forEach(clearTimeout);
  }, [
    started,
    reduceMotion,
    width,
    height,
    getTarget,
    markSplashDone,
    onFinish,
    overlay,
    background,
    swell,
    travel,
    orb,
    ripple,
    target,
  ]);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlay.get() }));
  const backgroundStyle = useAnimatedStyle(() => ({ opacity: background.get() }));

  const orbStyle = useAnimatedStyle(() => {
    const t = travel.get();
    const end = target.get();
    const start = PUPIL_SIZE * (1 + PUPIL_SWELL * swell.get());
    const size = interpolate(t, [0, 0.82, 1], [start, end.size * 1.07, end.size]);
    const cx = interpolate(t, [0, 1], [pupilX, end.cx]);
    const cy = interpolate(t, [0, 1], [pupilY, end.cy]);
    return {
      opacity: orb.get(),
      backgroundColor: interpolateColor(t, [0, 1], [palette.logo, palette.electric]),
      transform: [
        { translateX: cx - CIRCLE_BASE / 2 },
        { translateY: cy - CIRCLE_BASE / 2 },
        { scale: size / CIRCLE_BASE },
      ],
    };
  });

  const rippleStyle = useAnimatedStyle(() => {
    const r = ripple.get();
    const end = target.get();
    return {
      opacity: r === 0 ? 0 : 0.7 * (1 - r),
      transform: [
        { translateX: end.cx - CIRCLE_BASE / 2 },
        { translateY: end.cy - CIRCLE_BASE / 2 },
        { scale: (end.size / CIRCLE_BASE) * (1 + 0.55 * r) },
      ],
    };
  });

  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, styles.overlay, overlayStyle]}
      onLayout={() => {
        if (started) return;
        // Our first frame is identical to the native splash, so swap now.
        SplashScreen.hide();
        setStarted(true);
      }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View
        style={[StyleSheet.absoluteFill, { backgroundColor: palette.canvas }, backgroundStyle]}
      />
      <View style={[styles.mark, { left: markLeft, top: markTop }]}>
        {MARK_FACETS.map((d, i) => (
          <Facet
            key={d}
            d={d}
            color={palette.logo}
            delay={T.fold + (MARK_FACETS.length - 1 - i) * T.foldStagger}
            started={started && !reduceMotion}
          />
        ))}
      </View>
      <Animated.View style={[styles.circle, styles.ripple, { borderColor: palette.electric }, rippleStyle]} />
      <Animated.View style={[styles.circle, orbStyle]} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: { zIndex: 1000, pointerEvents: "none" },
  mark: { position: "absolute", width: MARK_SIZE, height: MARK_SIZE },
  facet: {
    ...StyleSheet.absoluteFill,
    transformOrigin: [MARK_EYE.x * SCALE, MARK_EYE.y * SCALE, 0],
  },
  circle: {
    position: "absolute",
    left: 0,
    top: 0,
    width: CIRCLE_BASE,
    height: CIRCLE_BASE,
    borderRadius: CIRCLE_BASE / 2,
  },
  ripple: { borderWidth: 3 },
});
