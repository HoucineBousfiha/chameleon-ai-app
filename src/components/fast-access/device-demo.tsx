import { Image } from "expo-image";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useEffect, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { I18nManager, Platform, StyleSheet, View } from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import Svg, { Circle, Path } from "react-native-svg";

import {
  MARK_EYE,
  MARK_FACETS,
  MARK_PUPIL_RADIUS,
  MARK_VIEWBOX,
} from "@/components/brand/chameleon-mark";
import { PracticeScene } from "@/components/onboarding/journey/practice-scene";
import { CameraChrome, RoundButton } from "@/components/record/camera-chrome";
import { AppText } from "@/components/ui/app-text";
import { useLanguage } from "@/i18n";
import { appAssetUrl } from "@/lib/imagekit";
import type { Worry } from "@/lib/onboarding/model";
import { useEmergencyInfo } from "@/lib/region/detect";
import { usePalette } from "@/theme/use-palette";

// A phone playing the gesture for one place: a hand comes in, does what a person
// would do (tap, swipe down, long-press), and the camera opens. Screens are drawn
// at a real phone's size and scaled down as one, so proportions stay true. The
// camera is the record screen's own controls. Under Reduce Motion it holds still,
// on the moment of the tap.

export type DemoPlace = "home" | "lock" | "control" | "tiles" | "icon";

const SCREEN_W = 402;
const SCREEN_H = 874;
const BEZEL = 14;
export const PHONE_RATIO = (SCREEN_W + BEZEL * 2) / (SCREEN_H + BEZEL * 2);

// The hand's image (design: /app-assets/onboarding/device/hand.png): 400 × 1163,
// fingertip at the very top, 61.75% across.
const HAND_W = 205;
const HAND_H = (HAND_W * 1163) / 400;
const HAND_TIP_X = HAND_W * 0.6175;

const asset = (name: string, width: number) =>
  appAssetUrl(`/app-assets/onboarding/device/${name}.png`, { width, format: "webp" });
const HAND_URL = asset("hand", 120);
const WALLPAPER_URL = asset("wallpaper", 200);
const APP_ICON_URL = asset("app-icon", 40);

export function preloadDeviceDemo() {
  void Image.prefetch([HAND_URL, WALLPAPER_URL, APP_ICON_URL]);
}

// Where things sit on the screen, in the screen's own points.
const ICON = 62;
const COLS = [28, 122, 216, 312];
const ROW_H = 96;
const FIRST_ROW = 84;
const WIDGET = { x: COLS[0], y: FIRST_ROW, size: 156 };
const LOCK_WIDGET = { x: 108, y: 306, size: 74 };
const CONTROL = { x: 170, y: 404, size: 66 };
const APP_ICON = { x: COLS[1], y: FIRST_ROW + ROW_H * 5 };
const MENU = { x: COLS[0], y: APP_ICON.y - 196, w: 300, rowH: 58 };

const center = (x: number, y: number, size: number) => [x + size / 2, y + size / 2] as const;
const WIDGET_C = center(WIDGET.x, WIDGET.y, WIDGET.size);
const LOCK_C = center(LOCK_WIDGET.x, LOCK_WIDGET.y, LOCK_WIDGET.size);
const CONTROL_C = center(CONTROL.x, CONTROL.y, CONTROL.size);
const ICON_C = center(APP_ICON.x, APP_ICON.y, ICON);
// Towards the end of the row: the finger stays off its words.
const MENU_C = [MENU.x + MENU.w * 0.7, MENU.y + MENU.rowH / 2] as const;
const OFF = { x: 340, y: 940 };

type Timeline = {
  ms: number;
  /** Where the fingertip is, at each moment (0–1 of the loop). */
  t: number[];
  x: number[];
  y: number[];
  /** The hand's size: it dips while pressing. */
  s: number[];
  tap: number;
  tapAt: readonly [number, number];
  /** The camera: starts opening, fully open, starts closing. */
  camera: readonly [number, number, number];
  /** Control Center or Quick Settings comes down. */
  panel?: readonly [number, number];
  /** The app icon's menu appears. */
  menu?: readonly [number, number];
  /** Face ID, between the tap and the camera. */
  unlock?: readonly [number, number];
};

const PANEL_TIMELINE: Timeline = {
  ms: 8200,
  t: [0, 0.05, 0.16, 0.19, 0.31, 0.34, 0.45, 0.48, 0.51, 0.54, 0.64, 1],
  x: [OFF.x, OFF.x, 342, 342, 342, 342, CONTROL_C[0], CONTROL_C[0], CONTROL_C[0], CONTROL_C[0], OFF.x, OFF.x],
  y: [OFF.y, OFF.y, 26, 26, 340, 340, CONTROL_C[1], CONTROL_C[1], CONTROL_C[1], CONTROL_C[1], OFF.y, OFF.y],
  s: [1, 1, 1, 0.94, 0.94, 1, 1, 1, 0.94, 1, 1, 1],
  tap: 0.51,
  tapAt: CONTROL_C,
  camera: [0.53, 0.61, 0.93],
  panel: [0.19, 0.31],
};

const TIMELINES: Record<DemoPlace, Timeline> = {
  home: {
    ms: 6200,
    t: [0, 0.08, 0.28, 0.33, 0.38, 0.42, 0.56, 1],
    x: [OFF.x, OFF.x, WIDGET_C[0], WIDGET_C[0], WIDGET_C[0], WIDGET_C[0], OFF.x, OFF.x],
    y: [OFF.y, OFF.y, WIDGET_C[1], WIDGET_C[1], WIDGET_C[1], WIDGET_C[1], OFF.y, OFF.y],
    s: [1, 1, 1, 1, 0.94, 1, 1, 1],
    tap: 0.38,
    tapAt: WIDGET_C,
    camera: [0.4, 0.5, 0.92],
  },
  lock: {
    ms: 7400,
    t: [0, 0.07, 0.26, 0.3, 0.34, 0.38, 0.52, 1],
    x: [OFF.x, OFF.x, LOCK_C[0], LOCK_C[0], LOCK_C[0], LOCK_C[0], OFF.x, OFF.x],
    y: [OFF.y, OFF.y, LOCK_C[1], LOCK_C[1], LOCK_C[1], LOCK_C[1], OFF.y, OFF.y],
    s: [1, 1, 1, 1, 0.94, 1, 1, 1],
    tap: 0.34,
    tapAt: LOCK_C,
    camera: [0.55, 0.62, 0.93],
    unlock: [0.37, 0.53],
  },
  control: PANEL_TIMELINE,
  tiles: PANEL_TIMELINE,
  icon: {
    ms: 8400,
    t: [0, 0.05, 0.2, 0.23, 0.38, 0.41, 0.5, 0.53, 0.56, 0.59, 0.7, 1],
    x: [OFF.x, OFF.x, ICON_C[0], ICON_C[0], ICON_C[0], ICON_C[0], MENU_C[0], MENU_C[0], MENU_C[0], MENU_C[0], OFF.x, OFF.x],
    y: [OFF.y, OFF.y, ICON_C[1], ICON_C[1], ICON_C[1], ICON_C[1], MENU_C[1], MENU_C[1], MENU_C[1], MENU_C[1], OFF.y, OFF.y],
    s: [1, 1, 1, 0.94, 0.94, 1, 1, 1, 0.94, 1, 1, 1],
    tap: 0.56,
    tapAt: MENU_C,
    camera: [0.58, 0.66, 0.93],
    menu: [0.33, 0.39],
  },
};

const clamped = (value: number, input: number[], output: number[]) => {
  "worklet";
  return interpolate(value, input, output, Extrapolation.CLAMP);
};

function Mark({ size, color, eye }: { size: number; color: string; eye: string }) {
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${MARK_VIEWBOX} ${MARK_VIEWBOX}`}>
      {MARK_FACETS.map((d) => (
        <Path key={d} d={d} fill={color} />
      ))}
      <Circle cx={MARK_EYE.x} cy={MARK_EYE.y} r={MARK_PUPIL_RADIUS} fill={eye} />
    </Svg>
  );
}

type Icon = SymbolViewProps["name"];
const APPS: Icon[] = [
  { ios: "phone.fill", android: "call" },
  { ios: "message.fill", android: "chat" },
  { ios: "camera.fill", android: "photo_camera" },
  { ios: "map.fill", android: "map" },
  { ios: "envelope.fill", android: "mail" },
  { ios: "music.note", android: "music_note" },
  { ios: "gearshape.fill", android: "settings" },
  { ios: "clock.fill", android: "schedule" },
  { ios: "calendar", android: "calendar_today" },
  { ios: "cloud.sun.fill", android: "partly_cloudy_day" },
  { ios: "note.text", android: "description" },
  { ios: "heart.fill", android: "favorite" },
];

function AppGlyph({ i, x, y }: { i: number; x: number; y: number }) {
  const { palette } = usePalette();
  const tint = [palette.success, palette.electric, palette.muted, ...palette.facets][i % (3 + palette.facets.length)];
  return (
    <View style={{ position: "absolute", left: x, top: y, width: ICON, alignItems: "center" }}>
      <View
        className="items-center justify-center"
        style={{ width: ICON, height: ICON, borderRadius: 15, backgroundColor: tint }}
      >
        <SymbolView name={APPS[i % APPS.length]} size={30} tintColor={palette.onElectric} />
      </View>
      {/* Too small to read at this size: only the texture of a label. */}
      <View className="mt-1.5 h-[6px] w-9 rounded-full bg-on-electric opacity-70" />
    </View>
  );
}

/** Rows of ordinary apps and the dock. `skip` leaves room for what's being shown. */
function HomeBase({ skip = [], children }: { skip?: string[]; children?: ReactNode }) {
  const { palette } = usePalette();
  const cells: { key: string; x: number; y: number }[] = [];
  for (let row = 0; row < 6; row++) {
    COLS.forEach((x, col) => cells.push({ key: `${row}-${col}`, x, y: FIRST_ROW + row * ROW_H }));
  }
  return (
    <>
      {cells
        .filter((c) => !skip.includes(c.key))
        .map((c, i) => (
          <AppGlyph key={c.key} i={i} x={c.x} y={c.y} />
        ))}
      <View
        style={{
          position: "absolute",
          left: 12,
          right: 12,
          bottom: 14,
          height: 94,
          borderRadius: 34,
          backgroundColor: palette.onElectric,
          opacity: 0.22,
        }}
      />
      {COLS.map((x, i) => (
        <View
          key={x}
          className="items-center justify-center"
          style={{ position: "absolute", left: x, top: SCREEN_H - 14 - 78, width: ICON, height: ICON, borderRadius: 15, backgroundColor: [palette.success, palette.electric, palette.facets[2], palette.facets[0]][i] }}
        >
          <SymbolView name={APPS[i]} size={30} tintColor={palette.onElectric} />
        </View>
      ))}
      {children}
    </>
  );
}

/** The Record widget, as targets/widgets/RecordWidget.swift draws it. */
function RecordWidgetMock() {
  const { t } = useTranslation();
  const { palette } = usePalette();
  return (
    <View
      className="items-center justify-center gap-3 bg-surface dark:bg-surface-dark"
      style={{ position: "absolute", left: WIDGET.x, top: WIDGET.y, width: WIDGET.size, height: WIDGET.size, borderRadius: 30 }}
    >
      <View className="h-[74px] w-[74px] items-center justify-center rounded-full bg-electric dark:bg-electric-dark">
        <Mark size={42} color={palette.onElectric} eye={palette.electric} />
        <View className="absolute end-0 top-0 h-5 w-5 rounded-full border-[3px] border-surface bg-danger dark:border-surface-dark dark:bg-danger-dark" />
      </View>
      <AppText weight="semibold" numberOfLines={1} className="text-[17px] text-ink dark:text-ink-dark">
        {t("fastAccess.recordVideo")}
      </AppText>
    </View>
  );
}

function LockScene({ progress, timeline }: { progress: SharedValue<number>; timeline: Timeline }) {
  const { palette } = usePalette();
  const { locale } = useLanguage();
  const when = new Date(2026, 0, 1, 9, 41);
  const clock = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", hour12: false }).format(when);
  const date = new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long" }).format(when);
  const [from, to] = timeline.unlock ?? [0, 1];
  const face = useAnimatedStyle(() => ({
    opacity: clamped(progress.get(), [from, from + 0.03, to - 0.03, to], [0, 1, 1, 0]),
    transform: [{ scale: clamped(progress.get(), [from, from + 0.06], [0.82, 1]) }],
  }));
  const round = (left: number, name: Icon) => (
    <View
      className="items-center justify-center rounded-full"
      style={{ position: "absolute", left, bottom: 44, width: 58, height: 58, backgroundColor: palette.camera, opacity: 0.55 }}
    >
      <SymbolView name={name} size={26} tintColor={palette.onElectric} />
    </View>
  );
  return (
    <>
      <View className="absolute inset-x-0 items-center" style={{ top: 118 }}>
        <SymbolView name={{ ios: "lock.fill", android: "lock" }} size={24} tintColor={palette.onElectric} />
        <AppText weight="semibold" numberOfLines={1} className="mt-3 text-[21px] text-on-electric">
          {date}
        </AppText>
        <AppText weight="bold" script="latin" className="text-[84px] leading-[96px] text-on-electric">
          {clock}
        </AppText>
      </View>
      <View
        className="items-center justify-center rounded-full bg-sheet dark:bg-sheet-dark"
        style={{ position: "absolute", left: LOCK_WIDGET.x, top: LOCK_WIDGET.y, width: LOCK_WIDGET.size, height: LOCK_WIDGET.size }}
      >
        <Mark size={44} color={palette.electric} eye={palette.sheet} />
      </View>
      <View
        className="items-center justify-center rounded-full"
        style={{ position: "absolute", left: LOCK_WIDGET.x + 112, top: LOCK_WIDGET.y, width: LOCK_WIDGET.size, height: LOCK_WIDGET.size, backgroundColor: palette.camera, opacity: 0.55 }}
      >
        <SymbolView name={{ ios: "phone.fill", android: "call" }} size={30} tintColor={palette.onElectric} />
      </View>
      {round(44, { ios: "flashlight.off.fill", android: "flashlight_on" })}
      {round(SCREEN_W - 44 - 58, { ios: "camera.fill", android: "photo_camera" })}
      {/* Face ID: unlocking comes before the app. */}
      <Animated.View
        className="items-center justify-center rounded-[34px]"
        style={[{ position: "absolute", left: SCREEN_W / 2 - 62, top: 520, width: 124, height: 124, backgroundColor: palette.camera }, face]}
      >
        <SymbolView name={{ ios: "faceid", android: "fingerprint" }} size={64} tintColor={palette.onElectric} />
      </Animated.View>
    </>
  );
}

const CONTROL_ICONS: Icon[] = [
  { ios: "airplane", android: "flight" },
  { ios: "wifi", android: "wifi" },
  { ios: "flashlight.off.fill", android: "flashlight_on" },
  { ios: "moon.fill", android: "dark_mode" },
  { ios: "timer", android: "timer" },
  { ios: "square.grid.2x2.fill", android: "calculate" },
];

function PanelScene({
  progress,
  timeline,
  tiles,
}: {
  progress: SharedValue<number>;
  timeline: Timeline;
  tiles: boolean;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const [from, to] = timeline.panel ?? [0, 1];
  const hide = timeline.camera[1];
  const style = useAnimatedStyle(() => ({
    opacity: clamped(progress.get(), [from, from + 0.03, hide, hide + 0.01], [0, 1, 1, 0]),
    transform: [{ translateY: clamped(progress.get(), [from, to], [-SCREEN_H * 0.4, 0]) }],
  }));
  const radius = tiles ? 22 : CONTROL.size / 2;
  const button = (x: number, y: number, name: Icon, on = false, key?: string) => (
    <View
      key={key}
      className="items-center justify-center"
      style={{
        position: "absolute",
        left: x,
        top: y,
        width: CONTROL.size,
        height: CONTROL.size,
        borderRadius: radius,
        backgroundColor: on ? palette.electric : palette.onElectric,
        opacity: on ? 1 : 0.28,
      }}
    >
      <SymbolView name={name} size={28} tintColor={palette.onElectric} />
    </View>
  );
  return (
    <>
      <HomeBase />
      <Animated.View style={[StyleSheet.absoluteFill, style]}>
        <View style={[StyleSheet.absoluteFill, { backgroundColor: palette.camera, opacity: 0.82 }]} />
        {CONTROL_ICONS.map((name, i) =>
          button([70, 170, 270][i % 3], 196 + Math.floor(i / 3) * 104, name, false, String(i)),
        )}
        {button(CONTROL.x, CONTROL.y, { ios: "video.fill", android: "videocam" }, true)}
        <AppText
          weight="semibold"
          numberOfLines={1}
          className="text-center text-[15px] text-on-electric"
          style={{ position: "absolute", left: 0, right: 0, top: CONTROL.y + CONTROL.size + 8 }}
        >
          {t("fastAccess.recordVideo")}
        </AppText>
        {button(70, CONTROL.y, { ios: "qrcode", android: "qr_code" })}
        {button(270, CONTROL.y, { ios: "bell.fill", android: "notifications" })}
      </Animated.View>
    </>
  );
}

function IconScene({ progress, timeline }: { progress: SharedValue<number>; timeline: Timeline }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const first = useEmergencyInfo().strip[0];
  const [from, to] = timeline.menu ?? [0, 1];
  // Gone once the camera covers it, so the plain Home Screen is what it closes to.
  const hide = timeline.camera[1];
  const dim = useAnimatedStyle(() => ({ opacity: 0.55 * clamped(progress.get(), [from, to, hide, hide + 0.01], [0, 1, 1, 0]) }));
  const menu = useAnimatedStyle(() => ({
    opacity: clamped(progress.get(), [from, to, hide, hide + 0.01], [0, 1, 1, 0]),
    transform: [{ scale: clamped(progress.get(), [from, to], [0.8, 1]) }],
  }));
  const row = (icon: Icon, label: string, last = false) => (
    <View
      className={`flex-row items-center px-4 ${last ? "" : "border-b border-line dark:border-line-dark"}`}
      style={{ height: MENU.rowH }}
    >
      <AppText weight="medium" numberOfLines={1} className="flex-1 text-[17px] text-ink dark:text-ink-dark" style={{ textAlign: "left" }}>
        {label}
      </AppText>
      <SymbolView name={icon} size={22} tintColor={palette.ink} />
    </View>
  );
  return (
    <>
      <HomeBase skip={["5-1"]} />
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: palette.camera }, dim]} />
      <View style={{ position: "absolute", left: APP_ICON.x, top: APP_ICON.y, width: ICON, alignItems: "center" }}>
        <Image source={APP_ICON_URL} accessible={false} style={{ width: ICON, height: ICON, borderRadius: 15 }} />
      </View>
      <Animated.View
        className="overflow-hidden rounded-[22px] bg-sheet dark:bg-sheet-dark"
        style={[{ position: "absolute", left: MENU.x, top: MENU.y, width: MENU.w }, menu]}
      >
        {row({ ios: "video.fill", android: "videocam" }, t("fastAccess.recordVideo"))}
        {row({ ios: "camera.fill", android: "photo_camera" }, t("fastAccess.takePhoto"), !first)}
        {first ? row({ ios: "phone.fill", android: "call" }, t("fastAccess.call", { number: first.number }), true) : null}
      </Animated.View>
    </>
  );
}

const noop = () => undefined;

function CameraLayer({
  scene,
  progress,
  timeline,
}: {
  scene: Worry;
  progress: SharedValue<number>;
  timeline: Timeline;
}) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const [start, full, end] = timeline.camera;
  const [ox, oy] = timeline.tapAt;
  // Grows out of what was tapped, the way an app opens.
  const style = useAnimatedStyle(() => {
    const p = progress.get();
    const s = clamped(p, [start, full], [0.25, 1]);
    return {
      opacity: clamped(p, [start, start + 0.02, end, end + 0.05], [0, 1, 1, 0]),
      transform: [
        { translateX: (ox - SCREEN_W / 2) * (1 - s) },
        { translateY: (oy - SCREEN_H / 2) * (1 - s) },
        { scale: s },
      ],
    };
  });
  return (
    <Animated.View
      style={[StyleSheet.absoluteFill, { backgroundColor: palette.camera, borderRadius: 44, overflow: "hidden" }, style]}
    >
      <PracticeScene scene={scene} />
      <CameraChrome
        mode="video"
        recording={false}
        elapsedMs={0}
        ending={false}
        hasMicrophone
        light={false}
        saving={false}
        notice={null}
        shutterDisabled={false}
        tipsOpen={false}
        flipDisabled={false}
        leading={
          <View className="w-[60px] items-center">
            <RoundButton icon={{ ios: "photo.on.rectangle", android: "photo_library" }} label={t("import.button")} onPress={noop} />
          </View>
        }
        onClose={noop}
        onToggleLight={noop}
        onOpenTips={noop}
        onCloseTips={noop}
        onSelectMode={noop}
        onShutter={noop}
        onFlip={noop}
      />
    </Animated.View>
  );
}

function StatusBar() {
  const { palette } = usePalette();
  const { locale } = useLanguage();
  const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", hour12: false }).format(new Date(2026, 0, 1, 9, 41));
  return (
    <View className="absolute inset-x-0 flex-row items-center justify-between px-9" style={{ top: 22, direction: "ltr" }}>
      <AppText weight="semibold" script="latin" className="text-[17px] text-on-electric">
        {time}
      </AppText>
      <View className="flex-row items-center gap-1.5">
        <SymbolView name={{ ios: "cellularbars", android: "signal_cellular_alt" }} size={18} tintColor={palette.onElectric} />
        <SymbolView name={{ ios: "wifi", android: "wifi" }} size={18} tintColor={palette.onElectric} />
        <SymbolView name={{ ios: "battery.100percent", android: "battery_full" }} size={24} tintColor={palette.onElectric} />
      </View>
    </View>
  );
}

function Hand({ progress, timeline }: { progress: SharedValue<number>; timeline: Timeline }) {
  const { palette } = usePalette();
  const [loaded, setLoaded] = useState(false);
  const { t, x, y, s } = timeline;
  // `left` is the reading start in RTL too, so the anchor flips with it.
  const anchor = I18nManager.isRTL ? HAND_W - HAND_TIP_X : HAND_TIP_X;
  const style = useAnimatedStyle(() => {
    const p = progress.get();
    const top = clamped(p, t, y);
    return {
      left: clamped(p, t, x) - anchor,
      top,
      // Solid over the phone, like a real hand: it only goes as it leaves below.
      opacity: clamped(top, [SCREEN_H - 90, OFF.y - 10], [1, 0]),
      transform: [{ scale: clamped(p, t, s) }],
    };
  });
  return (
    <Animated.View pointerEvents="none" style={[{ position: "absolute", width: HAND_W, height: HAND_H }, style]}>
      {loaded ? null : (
        // First launch with no network yet: still a finger pointing.
        <View style={{ position: "absolute", left: anchor - 70, top: 0 }}>
          <SymbolView name={{ ios: "hand.point.up.fill", android: "touch_app" }} size={140} tintColor={palette.ink} />
        </View>
      )}
      <Image
        source={HAND_URL}
        accessible={false}
        contentFit="contain"
        onLoad={() => setLoaded(true)}
        style={{ width: HAND_W, height: HAND_H, transform: I18nManager.isRTL ? [{ scaleX: -1 }] : undefined }}
      />
    </Animated.View>
  );
}

function TapRipple({ progress, timeline }: { progress: SharedValue<number>; timeline: Timeline }) {
  const { palette } = usePalette();
  const { tap, tapAt } = timeline;
  const R = 46;
  const style = useAnimatedStyle(() => ({
    opacity: clamped(progress.get(), [tap - 0.005, tap, tap + 0.07], [0, 0.9, 0]),
    transform: [{ scale: clamped(progress.get(), [tap, tap + 0.07], [0.5, 1.5]) }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: "absolute", left: tapAt[0] - R, top: tapAt[1] - R, width: R * 2, height: R * 2, borderRadius: R, borderWidth: 5, borderColor: palette.onElectric },
        style,
      ]}
    />
  );
}

/** Plays the gesture for `place` in a phone `height` points tall. */
export function DeviceDemo({ place, scene, height }: { place: DemoPlace; scene: Worry; height: number }) {
  const { t } = useTranslation();
  const { palette } = usePalette();
  const reduced = useReducedMotion();
  const timeline = TIMELINES[place];
  const progress = useSharedValue(timeline.tap);
  const width = height * PHONE_RATIO;
  const totalW = SCREEN_W + BEZEL * 2;
  const totalH = SCREEN_H + BEZEL * 2;
  const scale = height / totalH;

  useEffect(() => {
    if (reduced) {
      progress.set(timeline.tap);
      return;
    }
    progress.set(0);
    progress.set(withRepeat(withTiming(1, { duration: timeline.ms, easing: Easing.linear }), -1, false));
    return () => cancelAnimation(progress);
  }, [progress, reduced, timeline]);

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={t("fastAccess.guide.demoA11y", { place: t(`fastAccess.guide.places.${place}`) })}
      style={{ width, height }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={{
          position: "absolute",
          width: totalW,
          height: totalH,
          left: (width - totalW) / 2,
          top: (height - totalH) / 2,
          transform: [{ scale }],
        }}
      >
        {/* The body, the side buttons, then the screen. */}
        {Platform.OS === "ios" ? (
          <>
            <View className="absolute w-1.5 rounded-s-[3px]" style={{ left: -5, top: 180, height: 62, backgroundColor: palette.camera }} />
            <View className="absolute w-1.5 rounded-s-[3px]" style={{ left: -5, top: 258, height: 62, backgroundColor: palette.camera }} />
            <View className="absolute w-1.5 rounded-e-[3px]" style={{ right: -5, top: 226, height: 96, backgroundColor: palette.camera }} />
          </>
        ) : null}
        <View
          className="border border-line dark:border-line-dark"
          style={{ position: "absolute", inset: 0, borderRadius: 62, backgroundColor: palette.camera }}
        />
        <View
          style={{
            position: "absolute",
            left: BEZEL,
            top: BEZEL,
            width: SCREEN_W,
            height: SCREEN_H,
            borderRadius: 48,
            overflow: "hidden",
            backgroundColor: palette.electric,
          }}
        >
          <Image source={WALLPAPER_URL} accessible={false} contentFit="cover" style={StyleSheet.absoluteFill} />
          {place === "home" ? (
            <HomeBase skip={["0-0", "0-1", "1-0", "1-1"]}>
              <RecordWidgetMock />
            </HomeBase>
          ) : place === "lock" ? (
            <LockScene progress={progress} timeline={timeline} />
          ) : place === "icon" ? (
            <IconScene progress={progress} timeline={timeline} />
          ) : (
            <PanelScene progress={progress} timeline={timeline} tiles={place === "tiles"} />
          )}
          <TapRipple progress={progress} timeline={timeline} />
          <CameraLayer scene={scene} progress={progress} timeline={timeline} />
          <StatusBar />
          {Platform.OS === "ios" ? (
            <View className="absolute self-center rounded-full" style={{ top: 11, width: 124, height: 36, backgroundColor: palette.camera }} />
          ) : (
            <View className="absolute self-center rounded-full" style={{ top: 14, width: 24, height: 24, backgroundColor: palette.camera }} />
          )}
          <View className="absolute bottom-2 h-[5px] w-[140px] self-center rounded-full bg-on-electric opacity-80" />
        </View>
        {/* Over the body too: a real hand isn't cut off by the phone's edge. */}
        <View style={{ position: "absolute", left: BEZEL, top: BEZEL, width: SCREEN_W, height: SCREEN_H }}>
          <Hand progress={progress} timeline={timeline} />
        </View>
      </View>
    </View>
  );
}
