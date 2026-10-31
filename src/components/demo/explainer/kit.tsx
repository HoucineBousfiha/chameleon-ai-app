import {
  Canvas,
  Circle,
  DashPathEffect,
  Group,
  Path,
  Skia,
} from "@shopify/react-native-skia";
import { SymbolView, type SymbolViewProps } from "expo-symbols";
import { useMemo, type ReactNode } from "react";
import { View, type ViewStyle } from "react-native";
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  type SharedValue,
} from "react-native-reanimated";

import {
  MARK_EYE,
  MARK_FACETS,
  MARK_PUPIL_RADIUS,
  MARK_VIEWBOX,
} from "@/components/brand/chameleon-mark";
import { ClockProvider, useClock } from "@/components/demo/explainer/clock";
import { AppText } from "@/components/ui/app-text";
import { usePalette } from "@/theme/use-palette";

// The explainer's motion kit. Every chapter is drawn on a fixed stage of
// STAGE.width × STAGE.height units, scaled to the space on screen, so the
// compositions are exact on every device. Things move with keyframes read
// from the chapter clock (ms), like a Lottie file, but everything is real
// UI: text is translated, colours are theme tokens, icons are the system's.

export const STAGE = { width: 360, height: 420 } as const;

// Keyframes ------------------------------------------------------------------

export type Ease = "io" | "out" | "in" | "back" | "linear";
const EASE_CODES: Record<Ease, number> = {
  io: 0,
  out: 1,
  in: 2,
  back: 3,
  linear: 4,
};

export type Key = {
  /** Chapter time (ms). */
  at: number;
  x?: number;
  y?: number;
  /** Scale, 1 = natural size. */
  s?: number;
  /** Opacity 0–1. */
  o?: number;
  /** Rotation in degrees. */
  r?: number;
  /** Easing into this key. */
  ease?: Ease;
};

type Track = { ts: number[]; vs: number[]; es: number[] };
type Tracks = Record<"x" | "y" | "s" | "o" | "r", Track>;

function buildTracks(unsorted: readonly Key[]): Tracks {
  const keys = [...unsorted].sort((p, q) => p.at - q.at);
  const defaults = { x: 0, y: 0, s: 1, o: 1, r: 0 };
  const out = {} as Tracks;
  (Object.keys(defaults) as (keyof typeof defaults)[]).forEach((prop) => {
    const track: Track = { ts: [], vs: [], es: [] };
    let last =
      keys.find((k) => k[prop] !== undefined)?.[prop] ?? defaults[prop];
    keys.forEach((k) => {
      if (k[prop] !== undefined) last = k[prop] as number;
      track.ts.push(k.at);
      track.vs.push(last);
      track.es.push(EASE_CODES[k.ease ?? "io"]);
    });
    out[prop] = track;
  });
  return out;
}

export function ease(code: number, p: number) {
  "worklet";
  if (code === 0) return Easing.inOut(Easing.cubic)(p);
  if (code === 1) return Easing.out(Easing.cubic)(p);
  if (code === 2) return Easing.in(Easing.cubic)(p);
  if (code === 3) return Easing.out(Easing.back(1.5))(p);
  return p;
}

function sample(track: Track, t: number) {
  "worklet";
  const { ts, vs, es } = track;
  if (t <= ts[0]) return vs[0];
  for (let i = 1; i < ts.length; i++) {
    if (t <= ts[i]) {
      const span = ts[i] - ts[i - 1];
      const p = span <= 0 ? 1 : ease(es[i], (t - ts[i - 1]) / span);
      return vs[i - 1] + (vs[i] - vs[i - 1]) * p;
    }
  }
  return vs[vs.length - 1];
}

/** 0 → 1 between `from` and `to` (ms) on the chapter clock. */
export function useRamp(from: number, to: number, kind: Ease = "io") {
  const t = useClock();
  const code = EASE_CODES[kind];
  return useDerivedValue(() => {
    const p = Math.min(
      1,
      Math.max(0, (t.get() - from) / Math.max(1, to - from)),
    );
    return ease(code, p);
  });
}

/**
 * An element placed on the stage by its centre, animated through keyframes.
 * Properties a key leaves out keep their previous value.
 */
export function Move({
  keys,
  w,
  h,
  children,
  style,
}: {
  keys: readonly Key[];
  w: number;
  h: number;
  children: ReactNode;
  style?: ViewStyle;
}) {
  const t = useClock();
  const tracks = useMemo(() => buildTracks(keys), [keys]);
  const animated = useAnimatedStyle(() => {
    const now = t.get();
    return {
      opacity: sample(tracks.o, now),
      transform: [
        { translateX: sample(tracks.x, now) - w / 2 },
        { translateY: sample(tracks.y, now) - h / 2 },
        { scale: sample(tracks.s, now) },
        { rotate: `${sample(tracks.r, now)}deg` },
      ],
    };
  });
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        { position: "absolute", left: 0, top: 0, width: w, height: h },
        style,
        animated,
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Shorthand: pops in at (x, y) at `at`, and leaves at `out` if given. */
export function popKeys(x: number, y: number, at: number, out?: number): Key[] {
  const keys: Key[] = [
    { at, x, y, s: 0.4, o: 0 },
    { at: at + 380, s: 1, o: 1, ease: "back" },
  ];
  if (out !== undefined)
    keys.push({ at: out }, { at: out + 300, s: 0.85, o: 0 });
  return keys;
}

// The stage ------------------------------------------------------------------

/** Scales the fixed stage into `width` × `height`, centred. */
export function Stage({
  width,
  height,
  children,
}: {
  width: number;
  height: number;
  children: ReactNode;
}) {
  const scale = Math.min(width / STAGE.width, height / STAGE.height);
  return (
    <View
      style={{ width: STAGE.width * scale, height: STAGE.height * scale }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      <View
        style={{
          position: "absolute",
          width: STAGE.width,
          height: STAGE.height,
          left: (STAGE.width * scale - STAGE.width) / 2,
          top: (STAGE.height * scale - STAGE.height) / 2,
          transform: [{ scale }],
        }}
      >
        {children}
      </View>
    </View>
  );
}

/**
 * A Skia canvas covering the stage, for wires, signals and the logo. Skia
 * draws its children with its own renderer, which doesn't see React context
 * from outside the canvas: the chapter clock is handed in again here.
 */
export function Ink({ children }: { children: ReactNode }) {
  const clock = useClock();
  return (
    <Canvas
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: STAGE.width,
        height: STAGE.height,
      }}
    >
      <ClockProvider t={clock}>{children}</ClockProvider>
    </Canvas>
  );
}

// Wires and signals (inside <Ink>) ------------------------------------------

type Pt = readonly [number, number];

function control(from: Pt, to: Pt, bend: number): Pt {
  const mx = (from[0] + to[0]) / 2;
  const my = (from[1] + to[1]) / 2;
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy) || 1;
  return [mx - (dy / len) * bend, my + (dx / len) * bend];
}

/** A curved line that draws itself from `from` to `to` between `at` and `at + dur`. */
export function Wire({
  from,
  to,
  bend = 0,
  at,
  dur = 600,
  out,
  color,
  width = 2,
  dashed = false,
  opacity = 1,
}: {
  from: Pt;
  to: Pt;
  bend?: number;
  at: number;
  dur?: number;
  /** Fades out from this time. */
  out?: number;
  color: string;
  width?: number;
  dashed?: boolean;
  opacity?: number;
}) {
  const c = control(from, to, bend);
  const path = useMemo(
    () =>
      Skia.Path.MakeFromSVGString(
        `M ${from[0]} ${from[1]} Q ${c[0]} ${c[1]} ${to[0]} ${to[1]}`,
      )!,
    [from, to, c],
  );
  const draw = useRamp(at, at + dur, "out");
  const fade = useRamp(out ?? 1e9, (out ?? 1e9) + 300);
  const alpha = useDerivedValue(
    () => opacity * (draw.get() > 0 ? 1 : 0) * (1 - fade.get()),
  );
  return (
    <Path
      path={path}
      style="stroke"
      strokeWidth={width}
      strokeCap="round"
      color={color}
      start={0}
      end={draw}
      opacity={alpha}
    >
      {dashed ? <DashPathEffect intervals={[2, 7]} /> : null}
    </Path>
  );
}

/** A dot travelling along a wire's curve between `at` and `at + dur`. */
export function Signal({
  from,
  to,
  bend = 0,
  at,
  dur = 900,
  color,
  r = 5,
}: {
  from: Pt;
  to: Pt;
  bend?: number;
  at: number;
  dur?: number;
  color: string;
  r?: number;
}) {
  const t = useClock();
  const c = control(from, to, bend);
  const pos = useDerivedValue(() => {
    const raw = (t.get() - at) / dur;
    const p = ease(0, Math.min(1, Math.max(0, raw)));
    const u = 1 - p;
    return {
      x: u * u * from[0] + 2 * u * p * c[0] + p * p * to[0],
      y: u * u * from[1] + 2 * u * p * c[1] + p * p * to[1],
      o: raw <= 0 || raw >= 1 ? 0 : Math.min(1, raw * 6, (1 - raw) * 6),
    };
  });
  const cx = useDerivedValue(() => pos.get().x);
  const cy = useDerivedValue(() => pos.get().y);
  const o = useDerivedValue(() => pos.get().o);
  return (
    <Group opacity={o}>
      <Circle cx={cx} cy={cy} r={r * 2.2} color={color} opacity={0.22} />
      <Circle cx={cx} cy={cy} r={r} color={color} />
    </Group>
  );
}

/** A ring that grows and fades from (x, y) at `at`. */
export function Ripple({
  x,
  y,
  r = 30,
  at,
  dur = 900,
  color,
  width = 3,
}: {
  x: number;
  y: number;
  r?: number;
  at: number;
  dur?: number;
  color: string;
  width?: number;
}) {
  const p = useRamp(at, at + dur, "out");
  const radius = useDerivedValue(() => r * (0.5 + p.get()));
  const o = useDerivedValue(() =>
    p.get() > 0 && p.get() < 1 ? 1 - p.get() : 0,
  );
  return (
    <Circle
      cx={x}
      cy={y}
      r={radius}
      style="stroke"
      strokeWidth={width}
      color={color}
      opacity={o}
    />
  );
}

/**
 * The Chameleon AI mark from its real geometry: the six facets assemble
 * around the eye at `at`; the pupil glances along `look` (unit offsets).
 */
export function Mark({
  x,
  y,
  size,
  at,
  shiftFrom,
  look,
}: {
  x: number;
  y: number;
  size: number;
  at: number;
  /** From this time (ms), the facets cycle through the facet colours: the chameleon's colour shift. */
  shiftFrom?: number;
  look?: SharedValue<{ x: number; y: number }>;
}) {
  const { palette } = usePalette();
  const k = size / MARK_VIEWBOX;
  const paths = useMemo(
    () => MARK_FACETS.map((d) => Skia.Path.MakeFromSVGString(d)!),
    [],
  );
  const order = [1, 2, 3, 4, 5, 0];
  const pupilIn = useRamp(at + 200, at + 700, "back");
  const pupilR = useDerivedValue(() => MARK_PUPIL_RADIUS * pupilIn.get());
  const pupilX = useDerivedValue(() => MARK_EYE.x + (look?.get().x ?? 0) * 7);
  const pupilY = useDerivedValue(() => MARK_EYE.y + (look?.get().y ?? 0) * 7);
  return (
    <Group
      transform={[
        { translateX: x - MARK_EYE.x * k },
        { translateY: y - MARK_EYE.y * k },
        { scale: k },
      ]}
    >
      {paths.map((path, i) => (
        <Facet
          key={i}
          path={path}
          index={i}
          at={at + order.indexOf(i) * 80}
          shiftFrom={shiftFrom}
        />
      ))}
      <Circle cx={pupilX} cy={pupilY} r={pupilR} color={palette.electric} />
    </Group>
  );
}

function Facet({
  path,
  index,
  at,
  shiftFrom,
}: {
  path: ReturnType<typeof Skia.Path.MakeFromSVGString> & object;
  index: number;
  at: number;
  shiftFrom?: number;
}) {
  const { palette } = usePalette();
  const t = useClock();
  const p = useRamp(at, at + 600, "back");
  const stops = [palette.logo, ...palette.facets, palette.logo];
  const color = useDerivedValue(() => {
    if (shiftFrom === undefined || t.get() < shiftFrom) return palette.logo;
    // A wave of colour that travels round the eye, facet after facet.
    const phase = ((((t.get() - shiftFrom) / 2600 - index * 0.12) % 1) + 1) % 1;
    return interpolateColor(
      phase,
      stops.map((_, i) => i / (stops.length - 1)),
      stops,
    );
  });
  const transform = useDerivedValue(() => [
    { translateX: MARK_EYE.x },
    { translateY: MARK_EYE.y },
    { rotate: (1 - p.get()) * -0.9 },
    { scale: Math.max(0.001, p.get()) },
    { translateX: -MARK_EYE.x },
    { translateY: -MARK_EYE.y },
  ]);
  const o = useDerivedValue(() => Math.min(1, p.get() * 2));
  return <Path path={path} color={color} transform={transform} opacity={o} />;
}

// RN pieces --------------------------------------------------------------------

export function Icon({
  name,
  size = 20,
  color,
}: {
  name: SymbolViewProps["name"];
  size?: number;
  color?: string;
}) {
  const { palette } = usePalette();
  return (
    <SymbolView name={name} size={size} tintColor={color ?? palette.electric} />
  );
}

/** A round icon badge. */
export function Badge({
  icon,
  size = 34,
  tone = "soft",
}: {
  icon: SymbolViewProps["name"];
  size?: number;
  tone?: "soft" | "solid" | "success" | "danger" | "surface";
}) {
  const { palette } = usePalette();
  const bg = {
    soft: "bg-select dark:bg-select-dark",
    solid: "bg-electric dark:bg-electric-dark",
    success: "bg-success dark:bg-success-dark",
    danger: "bg-danger dark:bg-danger-dark",
    surface:
      "border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark",
  }[tone];
  const fg =
    tone === "soft" || tone === "surface"
      ? palette.electric
      : palette.onElectric;
  return (
    <View
      className={`items-center justify-center rounded-full ${bg}`}
      style={{ width: size, height: size }}
    >
      <Icon name={icon} size={size * 0.52} color={fg} />
    </View>
  );
}

/** A short label in a pill. */
export function Chip({
  label,
  icon,
  tone = "surface",
  dashed = false,
}: {
  label: string;
  icon?: SymbolViewProps["name"];
  tone?: "surface" | "solid" | "success" | "danger" | "soft";
  dashed?: boolean;
}) {
  const { palette } = usePalette();
  const box = {
    surface:
      "border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark",
    soft: "bg-select dark:bg-select-dark",
    solid: "bg-electric dark:bg-electric-dark",
    success: "bg-success dark:bg-success-dark",
    danger: "bg-danger dark:bg-danger-dark",
  }[tone];
  const text =
    tone === "surface" || tone === "soft"
      ? "text-ink dark:text-ink-dark"
      : "text-on-electric dark:text-on-electric-dark";
  const tint =
    tone === "surface" || tone === "soft"
      ? palette.electric
      : palette.onElectric;
  return (
    <View
      className={`flex-row items-center gap-1.5 self-center rounded-full px-3 py-1.5 ${box}`}
      style={
        dashed
          ? {
              borderStyle: "dashed",
              borderWidth: 1.5,
              borderColor: palette.muted,
            }
          : undefined
      }
    >
      {icon ? <Icon name={icon} size={14} color={tint} /> : null}
      <AppText
        weight="semibold"
        numberOfLines={2}
        className={`shrink text-center text-[12.5px] ${text}`}
      >
        {label}
      </AppText>
    </View>
  );
}

/** A card on the stage. */
export function Panel({
  children,
  className = "",
  style,
}: {
  children?: ReactNode;
  className?: string;
  style?: ViewStyle;
}) {
  return (
    <View
      className={`flex-1 overflow-hidden rounded-[18px] border border-line bg-sheet dark:border-line-dark dark:bg-sheet-dark ${className}`}
      style={style}
    >
      {children}
    </View>
  );
}

/** A small device: a black bezel around whatever its screen shows. */
export function MiniDevice({ children }: { children?: ReactNode }) {
  const { palette } = usePalette();
  return (
    <View
      className="flex-1 rounded-[26px] p-[5px]"
      style={{
        backgroundColor: palette.camera,
        borderWidth: 1.5,
        borderColor: palette.control,
      }}
    >
      <View className="flex-1 overflow-hidden rounded-[21px] bg-canvas dark:bg-canvas-dark">
        {children}
        <View
          className="absolute top-[6px] h-[10px] w-[38px] self-center rounded-full"
          style={{ backgroundColor: palette.camera }}
        />
      </View>
    </View>
  );
}

/** A frame from Sara's video: her car's rear, on the dark camera image. */
export function Still({ icon = 34 }: { icon?: number }) {
  const { palette } = usePalette();
  return (
    <View
      className="flex-1 items-center justify-center"
      style={{ backgroundColor: palette.camera }}
    >
      <View
        className="absolute inset-x-0 bottom-0"
        style={{ height: "36%", backgroundColor: palette.scrim }}
      />
      <Icon
        name={{ ios: "car.rear.fill", android: "directions_car" }}
        size={icon}
        color={palette.onElectric}
      />
    </View>
  );
}

/** A line of placeholder "text" in a card. */
export function Bar({
  width,
  tone = "line",
}: {
  width: number | `${number}%`;
  tone?: "line" | "electric";
}) {
  return (
    <View
      className={`h-[7px] rounded-full ${tone === "electric" ? "bg-electric dark:bg-electric-dark" : "bg-control dark:bg-control-dark"}`}
      style={{ width }}
    />
  );
}
