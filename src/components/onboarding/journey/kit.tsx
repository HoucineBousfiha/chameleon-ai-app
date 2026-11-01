import {
  BlurMask,
  Canvas,
  Oval,
} from "@shopify/react-native-skia";
import { Image, type ImageRef } from "expo-image";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { Pressable, ScrollView, useWindowDimensions, View, type ViewStyle } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { AppText } from "@/components/ui/app-text";
import { appAssetUrl } from "@/lib/imagekit";
import { usePalette } from "@/theme/use-palette";

// The journey's motion kit: the mascot, its halo, things rising in, and the
// layout every step shares. All of it stops under Reduce Motion.

export type MascotName =
  | "worried"
  | "camera"
  | "globe"
  | "listening"
  | "key"
  | "detective"
  | "checklist"
  | "star"
  | "proud"
  | "honest"
  | "shield";

const MASCOTS: MascotName[] = [
  "worried",
  "camera",
  "globe",
  "listening",
  "key",
  "detective",
  "checklist",
  "star",
  "proud",
  "honest",
  "shield",
];

// The cast is downloaded and decoded into memory from the moment onboarding
// mounts, and each view is handed the decoded image: no disk read and no decode
// when a step opens, so the mascot is simply there. One size for every scene
// (the largest). Decoded images take memory, so they're let go after onboarding.
const MASCOT_PT = 230;
const mascotUrl = (name: MascotName) =>
  appAssetUrl(`/app-assets/onboarding/mascot/${name}.png`, { width: MASCOT_PT, format: "webp" });

const decoded = new Map<MascotName, ImageRef>();
const decoding = new Set<MascotName>();
const decodedListeners = new Set<() => void>();

/** The display size of a step's main illustration on this device. */
export function useSceneSize() {
  const { height } = useWindowDimensions();
  return Math.round(Math.min(230, Math.max(120, height * 0.25)));
}

/**
 * Loads every mascot not in memory yet. Safe to call often: a failed one (no
 * network yet) is tried again on the next call.
 */
export function preloadMascots() {
  for (const name of MASCOTS) {
    if (decoded.has(name) || decoding.has(name)) continue;
    decoding.add(name);
    Image.loadAsync(mascotUrl(name))
      .then((image) => {
        decoded.set(name, image);
        decodedListeners.forEach((listener) => listener());
      })
      .catch(() => undefined)
      .finally(() => decoding.delete(name));
  }
}

export function releaseMascots() {
  decoded.clear();
}

function useDecodedMascot(name: MascotName) {
  return useSyncExternalStore(
    (listener) => {
      decodedListeners.add(listener);
      return () => decodedListeners.delete(listener);
    },
    () => decoded.get(name) ?? null,
  );
}

/** A value breathing 0 → 1 → 0 forever (0 under Reduce Motion). */
export function useBreath(duration = 2600, delay = 0) {
  const reduced = useReducedMotion();
  const value = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    value.set(
      withDelay(
        delay,
        withRepeat(
          withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }),
          -1,
          true,
        ),
      ),
    );
    return () => cancelAnimation(value);
  }, [delay, duration, reduced, value]);
  return value;
}

/** The chameleon, drifting slowly over its soft shadow. Decorative. */
export function Mascot({ name, size }: { name: MascotName; size: number }) {
  const { palette } = usePalette();
  const breath = useBreath(3600);
  const image = useDecodedMascot(name);
  const floating = useAnimatedStyle(() => ({
    transform: [{ translateY: -size * 0.015 * breath.get() }],
  }));
  const shadow = useAnimatedStyle(() => ({
    opacity: 1 - 0.15 * breath.get(),
    transform: [{ scaleX: 1 - 0.05 * breath.get() }],
  }));
  const shadowH = size * 0.14;
  return (
    <View
      style={{ width: size, height: size }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      <Animated.View
        style={[{ position: "absolute", bottom: -shadowH * 0.25, width: size, height: shadowH }, shadow]}
      >
        <Canvas style={{ width: size, height: shadowH }}>
          <Oval
            x={size * 0.2}
            y={shadowH * 0.25}
            width={size * 0.6}
            height={shadowH * 0.5}
            color={palette.shadow}
          >
            <BlurMask blur={6} style="normal" />
          </Oval>
        </Canvas>
      </Animated.View>
      <Animated.View style={floating}>
        {/* No entrance of its own: it arrives with the page. Keeps its space
            while still loading (first launch on a slow network), so nothing moves. */}
        {image ? (
          <Image
            source={image}
            accessible={false}
            contentFit="contain"
            allowDownscaling={false}
            style={{ width: size, height: size }}
          />
        ) : null}
      </Animated.View>
    </View>
  );
}

function HaloRing({ size, delay }: { size: number; delay: number }) {
  const { palette } = usePalette();
  const reduced = useReducedMotion();
  const p = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    p.set(
      withDelay(
        delay,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 2800, easing: Easing.out(Easing.cubic) }),
            withTiming(0, { duration: 0 }),
          ),
          -1,
        ),
      ),
    );
    return () => cancelAnimation(p);
  }, [delay, p, reduced]);
  const style = useAnimatedStyle(() => ({
    opacity: reduced ? 0.15 : 0.25 * (1 - p.get()),
    transform: [{ scale: 0.78 + 0.28 * p.get() }],
  }));
  return (
    <Animated.View
      style={[
        {
          position: "absolute",
          width: size,
          height: size,
          borderRadius: size / 2,
          borderWidth: 1.5,
          borderColor: palette.electric,
        },
        style,
      ]}
    />
  );
}

/** The mascot in a pulsing halo: the main illustration of a step. */
export function MascotScene({
  name,
  size,
  children,
}: {
  name: MascotName;
  size: number;
  /** Things placed over the scene: floating badges, bubbles. */
  children?: ReactNode;
}) {
  return (
    <View className="items-center justify-center self-center" style={{ width: "100%", height: size * 1.08 }}>
      <View
        className="absolute rounded-full bg-select dark:bg-select-dark"
        style={{ width: size * 0.95, height: size * 0.95 }}
      />
      <HaloRing size={size} delay={0} />
      <HaloRing size={size} delay={1400} />
      <Mascot name={name} size={size} />
      {children}
    </View>
  );
}

/** Rises into place, `order` steps after the screen appears. */
export function Rise({
  order = 0,
  style,
  children,
}: {
  order?: number;
  style?: ViewStyle;
  children: ReactNode;
}) {
  return (
    <Animated.View
      entering={FadeInDown.delay(40 + order * 45).duration(280).withInitialValues({
        opacity: 0,
        transform: [{ translateY: 10 }],
      })}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

/** The shared layout: illustration, title and body, content, pinned footer. */
export function StepFrame({
  scene,
  title,
  body,
  children,
  footer,
}: {
  scene?: ReactNode;
  title: string;
  body?: string;
  children?: ReactNode;
  footer: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View className="flex-1">
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        showsHorizontalScrollIndicator={false}
        // Short steps sit in the middle instead of leaving a hole above the button.
        contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingHorizontal: 24, paddingBottom: 12 }}
      >
        {/* Comes with the page: it doesn't rise on its own like the text. */}
        {scene ? <View style={{ marginTop: 6, marginBottom: 14 }}>{scene}</View> : null}
        <Rise order={1}>
          <AppText
            weight="extrabold"
            accessibilityRole="header"
            className="text-[28px] leading-[34px] text-ink dark:text-ink-dark"
            // `left` is the reading start: React Native swaps it in RTL layouts.
            style={{ textAlign: "left", letterSpacing: -0.5 }}
          >
            {title}
          </AppText>
        </Rise>
        {body ? (
          <Rise order={2}>
            <AppText
              className="mt-2 text-[16px] leading-[23px] text-muted dark:text-muted-dark"
              style={{ textAlign: "left" }}
            >
              {body}
            </AppText>
          </Rise>
        ) : null}
        {children}
      </ScrollView>
      <View style={{ paddingHorizontal: 24, paddingTop: 10, paddingBottom: insets.bottom + 12 }}>
        {footer}
      </View>
    </View>
  );
}

/** A quiet action under the main one. */
export function QuietButton({
  label,
  onPress,
  tone = "muted",
}: {
  label: string;
  onPress: () => void;
  tone?: "muted" | "danger" | "electric";
}) {
  const color = {
    muted: "text-muted dark:text-muted-dark",
    danger: "text-danger dark:text-danger-dark",
    electric: "text-electric dark:text-electric-dark",
  }[tone];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      onPress={onPress}
      className="mt-2 h-11 items-center justify-center active:opacity-60"
    >
      <AppText weight="semibold" className={`text-[15px] ${color}`}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** An icon in a soft rounded square. */
export function IconTile({
  icon,
  size = 40,
  tone = "soft",
}: {
  icon: SymbolViewProps["name"];
  size?: number;
  tone?: "soft" | "solid" | "success" | "danger";
}) {
  const { palette } = usePalette();
  const box = {
    soft: "bg-select dark:bg-select-dark",
    solid: "bg-electric dark:bg-electric-dark",
    success: "bg-success-soft dark:bg-success-soft-dark",
    danger: "bg-select dark:bg-select-dark",
  }[tone];
  const tint = {
    soft: palette.electric,
    solid: palette.onElectric,
    success: palette.success,
    danger: palette.danger,
  }[tone];
  return (
    <View
      className={`items-center justify-center rounded-[12px] ${box}`}
      style={{ width: size, height: size }}
    >
      <SymbolView name={icon} size={size * 0.5} tintColor={tint} />
    </View>
  );
}
