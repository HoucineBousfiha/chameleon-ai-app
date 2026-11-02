import { Canvas, Circle, Group, Path, Skia } from "@shopify/react-native-skia";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { router, useIsFocused, type Href } from "expo-router";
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
// eye ring and the gapped fingerprint rings, with the ways to capture around
// it. Drawn on the device (no download), so it's there on the first frame.
//
// - The pupil (and the title under it) records: the camera opens on video.
// - The top badges are real shortcuts: video, photo (camera in that mode).
// - The bottom badges (voice note, description) only say what can be added
//   to the incident afterwards: smaller and flat, so they don't look tappable.
//
// Motion stays quiet: the rings sway, the badges float, and now and then the
// pupil glances at a badge or blinks. Pressing gives a pulse ring and the
// pupil looks at what was pressed. All of it runs on the UI thread
// (Reanimated + Skia), stops when Home isn't visible or the app is in the
// background, and is off with Reduce Motion (the press feedback stays).

const MAX_WIDTH = 360;
const HEIGHT_RATIO = 0.8;
/** The title and subtitle under the eye. */
const LABEL_HEIGHT = 56;

type Mode = "video" | "photo";

type BadgeSpec = {
  icon: SymbolViewProps["name"];
  /** Which diagonal, from the eye centre. */
  x: -1 | 1;
  y: -1 | 1;
  /** Shortcut to the camera in this mode; decorative when absent. */
  mode?: Mode;
  /** Index in palette.bloom.tints. */
  tint: number;
  /** Float period (ms) and amplitude (px): each its own, so they never sync. */
  period: number;
  amp: number;
};

// Diagonals, like the illustration (no reading order).
const BADGES: BadgeSpec[] = [
  {
    icon: { ios: "video.fill", android: "videocam" },
    x: -1,
    y: -1,
    mode: "video",
    tint: 1,
    period: 2600,
    amp: -4,
  },
  {
    icon: { ios: "camera.fill", android: "photo_camera" },
    x: 1,
    y: -1,
    mode: "photo",
    tint: 5,
    period: 3100,
    amp: 4,
  },
  {
    icon: { ios: "mic", android: "mic" },
    x: -1,
    y: 1,
    tint: 0,
    period: 3400,
    amp: -3,
  },
  {
    icon: { ios: "doc.text", android: "description" },
    x: 1,
    y: 1,
    tint: 3,
    period: 2900,
    amp: 3,
  },
];
/** Angle of the badges from the horizontal axis. */
const BADGE_ANGLE = (38 * Math.PI) / 180;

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

/** `maxHeight`: the space Home leaves it; the eye shrinks to fit small phones. */
export function RecordButton({
  maxHeight,
  onOpen,
}: {
  maxHeight?: number;
  /** Instead of opening the camera (the onboarding's practice). */
  onOpen?: () => void;
}) {
  const { t } = useTranslation();
  const { palette, scheme } = usePalette();
  const { width: windowWidth } = useWindowDimensions();
  const width = Math.min(
    windowWidth - 32,
    MAX_WIDTH,
    maxHeight ? (maxHeight - LABEL_HEIGHT) / HEIGHT_RATIO : Infinity,
  );
  const height = width * HEIGHT_RATIO;
  const cx = width / 2;
  const cy = height / 2;

  // Sizes from the illustration, scaled to the pupil (the button).
  const pupilR = width * 0.16;
  const ringR = pupilR * 1.45;
  const ringStroke = Math.max(5, width * 0.018);
  const midR = ringR * 1.24;
  const outerR = ringR * 1.46;
  // Badges sit just outside the rings, never on them.
  const badgeSize = Math.round(width * 0.16);
  const badgeDistance = outerR + badgeSize / 2 + width * 0.03;
  const badgeDx = Math.cos(BADGE_ANGLE) * badgeDistance;
  const badgeDy = Math.sin(BADGE_ANGLE) * badgeDistance;

  const tints = palette.bloom.tints;
  const iconColor = scheme === "dark" ? palette.ink : palette.electricDeep;

  const paths = useMemo(
    () => ({
      outer: gappedRing(cx, cy, outerR, 2, 22),
      mid: gappedRing(cx, cy, midR, 3, 18),
      // 86% drawn, like the illustration's record ring.
      ring: gappedRing(cx, cy, ringR, 1, 50),
    }),
    [cx, cy, outerR, midR, ringR],
  );

  const running = useMotionAllowed();
  const sway = useWave(12000, running);
  const breathe = useWave(5000, running);

  // Pupil: glances, blinks, the press, and the pulse ring of a press.
  const glanceX = useSharedValue(0);
  const glanceY = useSharedValue(0);
  const lid = useSharedValue(1);
  const press = useSharedValue(1);
  const pulse = useSharedValue(0);
  const reach = pupilR * 0.18;

  const lookAt = (x: number, y: number) => {
    glanceX.set(
      withTiming(x * Math.cos(BADGE_ANGLE) * reach, { duration: 160 }),
    );
    glanceY.set(
      withTiming(y * Math.sin(BADGE_ANGLE) * reach, { duration: 160 }),
    );
  };
  const lookBack = () => {
    glanceX.set(withTiming(0, { duration: 420 }));
    glanceY.set(withTiming(0, { duration: 420 }));
  };

  useEffect(() => {
    if (!running) return;
    let timer: ReturnType<typeof setTimeout>;
    let count = 0;
    const next = () => {
      // Every 4–7 s; every third time a blink instead of a glance.
      timer = setTimeout(
        () => {
          count += 1;
          if (count % 3 === 0) {
            lid.set(
              withSequence(
                withTiming(0.08, { duration: 90 }),
                withTiming(1, { duration: 150 }),
              ),
            );
          } else {
            const badge = BADGES[Math.floor(Math.random() * BADGES.length)];
            const glance = (v: number) =>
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
            glanceX.set(glance(badge.x * Math.cos(BADGE_ANGLE) * reach));
            glanceY.set(glance(badge.y * Math.sin(BADGE_ANGLE) * reach));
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
  }, [running, reach, glanceX, glanceY, lid]);

  const pressIn = () => {
    press.set(withTiming(0.9, { duration: 110 }));
    pulse.set(0);
    pulse.set(
      withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }),
    );
  };
  const pressOut = () => {
    press.set(withSpring(1, { damping: 12, stiffness: 220 }));
  };
  const open = (mode: Mode) => {
    haptic.tick();
    if (onOpen) onOpen();
    else router.push(`/record?mode=${mode}` as Href);
  };

  const center = { x: cx, y: cy };
  const outerTransform = useDerivedValue(() => [
    { rotate: ((-18 + sway.get() * 36) * Math.PI) / 180 },
  ]);
  const midTransform = useDerivedValue(() => [
    { rotate: ((14 - sway.get() * 28) * Math.PI) / 180 },
  ]);
  const ringTransform = useDerivedValue(() => [
    // The gap rests at the bottom-left, like the illustration.
    { rotate: ((200 - sway.get() * 14) * Math.PI) / 180 },
    // Tightens a little with the press.
    { scale: 1 - (1 - press.get()) * 0.4 },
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
  const pulseR = useDerivedValue(
    () => ringR + pulse.get() * (outerR - ringR + 18),
  );
  const pulseOpacity = useDerivedValue(() => (1 - pulse.get()) * 0.6);

  return (
    <View className="items-center self-center">
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t("home.recordTitle")}
        accessibilityHint={t("home.recordHint")}
        onPressIn={pressIn}
        onPressOut={pressOut}
        onPress={() => open("video")}
        className="items-center"
      >
        <View style={{ width, height }}>
          <Canvas style={{ width, height }}>
            {/* Halo */}
            <Group transform={haloTransform} origin={center}>
              <Circle
                cx={cx}
                cy={cy}
                r={outerR + 6}
                color={tints[2]}
                opacity={0.35}
              />
              <Circle
                cx={cx}
                cy={cy}
                r={ringR * 1.16}
                color={tints[3]}
                opacity={0.6}
              />
            </Group>
            {/* Fingerprint rings, swaying in opposite directions */}
            <Group transform={outerTransform} origin={center}>
              <Path
                path={paths.outer}
                style="stroke"
                strokeWidth={ringStroke * 0.45}
                strokeCap="round"
                color={palette.electric}
                opacity={0.25}
              />
            </Group>
            <Group transform={midTransform} origin={center}>
              <Path
                path={paths.mid}
                style="stroke"
                strokeWidth={ringStroke * 0.5}
                strokeCap="round"
                color={palette.electric}
                opacity={0.45}
              />
            </Group>
            {/* Press pulse */}
            <Circle
              cx={cx}
              cy={cy}
              r={pulseR}
              style="stroke"
              strokeWidth={ringStroke * 0.5}
              color={palette.electric}
              opacity={pulseOpacity}
            />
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
            {/* Pupil = the button, with a catchlight */}
            <Group transform={pupilTransform} origin={center}>
              <Circle cx={cx} cy={cy} r={pupilR} color={palette.electric} />
              <Circle
                cx={cx - pupilR * 0.34}
                cy={cy - pupilR * 0.34}
                r={pupilR * 0.15}
                color={palette.onElectric}
                opacity={0.9}
              />
            </Group>
          </Canvas>
        </View>

        <AppText
          weight="bold"
          numberOfLines={2}
          className="px-5 text-center text-[20px] leading-[26px] text-ink dark:text-ink-dark"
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

      {BADGES.map((badge, index) => {
        const size = badge.mode ? badgeSize : Math.round(badgeSize * 0.78);
        const mode = badge.mode;
        return (
          <Badge
            key={index}
            spec={badge}
            size={size}
            left={cx + badge.x * badgeDx - size / 2}
            top={cy + badge.y * badgeDy - size / 2}
            background={tints[badge.tint]}
            iconColor={iconColor}
            running={running}
            label={
              mode === "photo"
                ? t("fastAccess.takePhoto")
                : t("fastAccess.recordVideo")
            }
            onPressIn={() => {
              lookAt(badge.x, badge.y);
              pressIn();
            }}
            onPressOut={() => {
              lookBack();
              pressOut();
            }}
            onPress={mode ? () => open(mode) : undefined}
          />
        );
      })}
    </View>
  );
}

/**
 * A way to capture, floating gently. With a mode, a real button (camera in
 * that mode); without, a flat decorative hint.
 */
function Badge({
  spec,
  size,
  left,
  top,
  background,
  iconColor,
  running,
  label,
  onPressIn,
  onPressOut,
  onPress,
}: {
  spec: BadgeSpec;
  size: number;
  left: number;
  top: number;
  background: string;
  iconColor: string;
  running: boolean;
  label: string;
  onPressIn: () => void;
  onPressOut: () => void;
  onPress?: () => void;
}) {
  const float: SharedValue<number> = useWave(spec.period, running);
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: float.get() * spec.amp }, { scale: scale.get() }],
  }));
  const icon = (
    <SymbolView name={spec.icon} size={size * 0.44} tintColor={iconColor} />
  );

  if (!onPress) {
    return (
      <Animated.View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        className="absolute items-center justify-center rounded-full"
        style={[
          {
            left,
            top,
            width: size,
            height: size,
            backgroundColor: background,
            opacity: 0.7,
          },
          style,
        ]}
      >
        {icon}
      </Animated.View>
    );
  }

  return (
    <Animated.View className="absolute" style={[{ left, top }, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        hitSlop={10}
        onPressIn={() => {
          scale.set(withTiming(0.88, { duration: 100 }));
          onPressIn();
        }}
        onPressOut={() => {
          scale.set(withSpring(1, { damping: 12, stiffness: 240 }));
          onPressOut();
        }}
        onPress={onPress}
        className="items-center justify-center rounded-full"
        style={{
          width: size,
          height: size,
          backgroundColor: background,
          boxShadow: "0 6px 14px rgba(2, 70, 241, 0.18)",
        }}
      >
        {icon}
      </Pressable>
    </Animated.View>
  );
}
