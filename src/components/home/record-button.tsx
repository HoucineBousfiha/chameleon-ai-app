import { Canvas, Circle, Group, Path, Skia } from "@shopify/react-native-skia";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { router, useIsFocused } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { AppState, Pressable, View, useWindowDimensions } from "react-native";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";

import { AppText } from "@/components/ui/app-text";
import { haptic } from "@/lib/haptics";
import { usePalette } from "@/theme/use-palette";

// The main action (design/Home.png): opens the camera to record evidence.
// Drawn as the "eye" of the onboarding illustration (design/onboarding/
// illustrations, capture scene): the pupil is the record button, inside the
// eye ring and the gapped fingerprint rings, with the four ways to capture
// (video, photo, voice, note) around it. Everything is drawn on the device
// (no download), so it's there on the first frame.
//
// Motion stays quiet: the rings sway and the badges float slowly, and now
// and then the pupil glances at one of the badges or blinks. All of it runs
// on the UI thread (Reanimated + Skia), stops when Home isn't visible or the
// app is in the background, and is off with Reduce Motion.

const MAX_WIDTH = 340;
const HEIGHT_RATIO = 0.82;

/** The four badges, on the diagonals like the illustration (no reading order). */
const BADGES: {
  icon: SymbolViewProps["name"];
  /** Position from the eye centre, as a share of the width / height. */
  dx: number;
  dy: number;
  tint: number;
  /** Float period (ms) and amplitude (px): each its own, so they never sync. */
  period: number;
  amp: number;
}[] = [
  {
    icon: { ios: "video", android: "videocam" },
    dx: -0.38,
    dy: -0.31,
    tint: 1,
    period: 2600,
    amp: -5,
  },
  {
    icon: { ios: "camera", android: "photo_camera" },
    dx: 0.38,
    dy: -0.31,
    tint: 5,
    period: 3100,
    amp: 4,
  },
  {
    icon: { ios: "mic", android: "mic" },
    dx: -0.38,
    dy: 0.31,
    tint: 0,
    period: 3400,
    amp: -4,
  },
  {
    icon: { ios: "doc.text", android: "description" },
    dx: 0.38,
    dy: 0.31,
    tint: 3,
    period: 2900,
    amp: 5,
  },
];

/** `count` arcs around a circle of radius `r`, each with a gap of `gap` degrees. */
function gappedRing(
  cx: number,
  cy: number,
  r: number,
  count: number,
  gap: number,
) {
  const builder = Skia.PathBuilder.Make();
  const rect = Skia.XYWHRect(cx - r, cy - r, r * 2, r * 2);
  const span = 360 / count;
  for (let i = 0; i < count; i++) {
    builder.arcToOval(rect, -90 + i * span + gap / 2, span - gap, true);
  }
  return builder.detach();
}

function eyeRing(cx: number, cy: number, r: number) {
  // 86% drawn, like the illustration's record ring.
  return Skia.PathBuilder.Make()
    .arcToOval(Skia.XYWHRect(cx - r, cy - r, r * 2, r * 2), -90, 310, true)
    .detach();
}

/** Whether the loops should run: Home on screen, app in front, motion allowed. */
function useMotionAllowed() {
  const focused = useIsFocused();
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState(AppState.currentState === "active");
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) =>
      setActive(state === "active"),
    );
    return () => sub.remove();
  }, []);
  return focused && active && !reduceMotion;
}

/** 0 → 1 → 0, forever, ease in-out: a breathing / swaying driver. */
function useWave(period: number, running: boolean) {
  const value = useSharedValue(0);
  useEffect(() => {
    if (!running) {
      cancelAnimation(value);
      value.set(withTiming(0, { duration: 400 }));
      return;
    }
    value.set(
      withRepeat(
        withTiming(1, {
          duration: period / 2,
          easing: Easing.inOut(Easing.sin),
        }),
        -1,
        true,
      ),
    );
    return () => cancelAnimation(value);
  }, [period, running, value]);
  return value;
}

export function RecordButton() {
  const { t } = useTranslation();
  const { palette, scheme } = usePalette();
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.min(windowWidth - 32, MAX_WIDTH);
  const height = width * HEIGHT_RATIO;
  const cx = width / 2;
  const cy = height / 2;

  // Sizes from the illustration, scaled to the pupil (the button).
  const pupilR = width * 0.17;
  const ringR = pupilR * 1.42;
  const ringStroke = Math.max(4, width * 0.017);
  const midR = ringR * 1.27;
  const outerR = ringR * 1.53;
  const badgeSize = Math.round(width * 0.17);

  const tints = palette.bloom.tints;
  const iconColor = scheme === "dark" ? palette.ink : palette.electricDeep;

  const paths = useMemo(
    () => ({
      outer: gappedRing(cx, cy, outerR, 2, 18),
      mid: gappedRing(cx, cy, midR, 3, 16),
      ring: eyeRing(cx, cy, ringR),
    }),
    [cx, cy, outerR, midR, ringR],
  );

  const running = useMotionAllowed();
  const sway = useWave(10000, running);
  const breathe = useWave(5000, running);

  // Pupil: a glance towards a badge, a blink, and the press.
  const glanceX = useSharedValue(0);
  const glanceY = useSharedValue(0);
  const lid = useSharedValue(1);
  const press = useSharedValue(1);

  useEffect(() => {
    if (!running) return;
    let timer: ReturnType<typeof setTimeout>;
    let count = 0;
    const reach = pupilR * 0.16;
    const next = () => {
      // Every 4–7 s; every third time a blink instead of a glance.
      timer = setTimeout(
        () => {
          count += 1;
          if (count % 3 === 0) {
            lid.set(
              withSequence(
                withTiming(0.1, { duration: 90 }),
                withTiming(1, { duration: 140 }),
              ),
            );
          } else {
            const badge = BADGES[Math.floor(Math.random() * BADGES.length)];
            const length = Math.hypot(badge.dx, badge.dy);
            const look = (v: number) =>
              withSequence(
                withTiming(v, {
                  duration: 380,
                  easing: Easing.out(Easing.cubic),
                }),
                withDelay(
                  900,
                  withTiming(0, {
                    duration: 520,
                    easing: Easing.inOut(Easing.cubic),
                  }),
                ),
              );
            glanceX.set(look((badge.dx / length) * reach));
            glanceY.set(look((badge.dy / length) * reach));
          }
          next();
        },
        4000 + Math.random() * 3000,
      );
    };
    next();
    return () => {
      clearTimeout(timer);
      glanceX.set(withTiming(0, { duration: 300 }));
      glanceY.set(withTiming(0, { duration: 300 }));
      lid.set(1);
    };
  }, [running, pupilR, glanceX, glanceY, lid]);

  const center = { x: cx, y: cy };
  const outerTransform = useDerivedValue(() => [
    { rotate: ((-20 + sway.get() * 40) * Math.PI) / 180 },
  ]);
  const midTransform = useDerivedValue(() => [
    { rotate: ((16 - sway.get() * 32) * Math.PI) / 180 },
  ]);
  const ringTransform = useDerivedValue(() => [
    { rotate: ((40 - sway.get() * 14) * Math.PI) / 180 },
  ]);
  const haloTransform = useDerivedValue(() => [
    { scale: 1 + breathe.get() * 0.04 },
  ]);
  const pupilTransform = useDerivedValue(() => [
    { translateX: glanceX.get() },
    { translateY: glanceY.get() },
    { scale: press.get() * (1 + breathe.get() * 0.03) },
    { scaleY: lid.get() },
  ]);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("home.recordTitle")}
      accessibilityHint={t("home.recordHint")}
      onPressIn={() => {
        press.set(withTiming(0.9, { duration: 120 }));
      }}
      onPressOut={() => {
        press.set(withSpring(1, { damping: 12, stiffness: 220 }));
      }}
      onPress={() => {
        haptic.tick();
        router.push("/record");
      }}
      className="items-center self-center"
    >
      <View style={{ width, height }}>
        <Canvas style={{ width, height }}>
          {/* Halo */}
          <Group transform={haloTransform} origin={center}>
            <Circle
              cx={cx}
              cy={cy}
              r={outerR * 1.06}
              color={tints[2]}
              opacity={0.3}
            />
            <Circle
              cx={cx}
              cy={cy}
              r={midR * 1.08}
              color={tints[2]}
              opacity={0.45}
            />
            <Circle
              cx={cx}
              cy={cy}
              r={ringR * 1.18}
              color={tints[3]}
              opacity={0.6}
            />
          </Group>
          {/* Fingerprint rings, swaying in opposite directions */}
          <Group transform={outerTransform} origin={center}>
            <Path
              path={paths.outer}
              style="stroke"
              strokeWidth={ringStroke * 0.5}
              strokeCap="round"
              color={palette.electric}
              opacity={0.3}
            />
          </Group>
          <Group transform={midTransform} origin={center}>
            <Path
              path={paths.mid}
              style="stroke"
              strokeWidth={ringStroke * 0.5}
              strokeCap="round"
              color={palette.electric}
              opacity={0.48}
            />
          </Group>
          {/* Eye ring */}
          <Group transform={ringTransform} origin={center}>
            <Path
              path={paths.ring}
              style="stroke"
              strokeWidth={ringStroke}
              strokeCap="round"
              color={palette.electric}
            />
          </Group>
          {/* Pupil = the button, with a catchlight that follows the glance */}
          <Group transform={pupilTransform} origin={center}>
            <Circle cx={cx} cy={cy} r={pupilR} color={palette.electric} />
            <Circle
              cx={cx - pupilR * 0.34}
              cy={cy - pupilR * 0.34}
              r={pupilR * 0.16}
              color={palette.onElectric}
              opacity={0.85}
            />
          </Group>
        </Canvas>

        {BADGES.map((badge, index) => (
          <Badge
            key={index}
            icon={badge.icon}
            size={badgeSize}
            left={cx + badge.dx * width - badgeSize / 2}
            top={cy + badge.dy * height - badgeSize / 2}
            background={tints[badge.tint]}
            iconColor={iconColor}
            period={badge.period}
            amp={badge.amp}
            running={running}
          />
        ))}
      </View>

      <AppText
        weight="bold"
        numberOfLines={2}
        className="mt-1 px-5 text-center text-[20px] leading-[26px] text-ink dark:text-ink-dark"
      >
        {t("home.recordTitle")}
      </AppText>
      <AppText
        weight="medium"
        className="mt-0.5 text-center text-[13px] text-muted dark:text-muted-dark"
      >
        {t("home.recordModes")}
      </AppText>
    </Pressable>
  );
}

/** One way to capture, floating gently. Decorative: the button says it all. */
function Badge({
  icon,
  size,
  left,
  top,
  background,
  iconColor,
  period,
  amp,
  running,
}: {
  icon: SymbolViewProps["name"];
  size: number;
  left: number;
  top: number;
  background: string;
  iconColor: string;
  period: number;
  amp: number;
  running: boolean;
}) {
  const float: SharedValue<number> = useWave(period, running);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: float.get() * amp }],
  }));
  return (
    <Animated.View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
      className="absolute items-center justify-center rounded-full"
      style={[
        { left, top, width: size, height: size, backgroundColor: background },
        style,
      ]}
    >
      <SymbolView name={icon} size={size * 0.44} tintColor={iconColor} />
    </Animated.View>
  );
}
