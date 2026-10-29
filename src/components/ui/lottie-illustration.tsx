import {
  BlurMask,
  Canvas,
  Group,
  Oval,
  Skia,
  Skottie,
} from "@shopify/react-native-skia";
import { useIsFocused } from "expo-router";
import { useEffect, useMemo, useState } from "react";
import { AppState, View } from "react-native";
import Animated, {
  FadeIn,
  useDerivedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";

import { useIntro } from "@/components/splash/intro";
import { usePalette } from "@/theme/use-palette";

// Animated illustrations from design/onboarding/illustrations, hosted in
// ImageKit. Each Lottie file has an `intro` marker (played once) and a `loop`
// marker (repeated). All of them use a 560 × 440 px canvas.

/** Height = width × LOTTIE_ASPECT. */
export const LOTTIE_ASPECT = 440 / 560;

/** Soft ground shadow under a scene, in Lottie px: centre, half-width, half-height. */
export type GroundShadow = { cx: number; cy: number; rx: number; ry: number };
const SHADOW_BLUR = 8;

// One request per file per app run. Failures are forgotten so a later mount retries.
const cache = new Map<string, Promise<string>>();

export function loadLottie(url: string) {
  let pending = cache.get(url);
  if (!pending) {
    pending = fetch(url).then((res) => {
      if (!res.ok) throw new Error(`Illustration ${url}: HTTP ${res.status}`);
      return res.text();
    });
    pending.catch(() => cache.delete(url));
    cache.set(url, pending);
  }
  return pending;
}

type Segments = { introEnd: number; loopStart: number; loopLength: number };

function readSegments(json: string, totalFrames: number): Segments {
  try {
    const markers: { cm: string; tm: number; dr: number }[] =
      JSON.parse(json).markers ?? [];
    const intro = markers.find((m) => m.cm === "intro");
    const loop = markers.find((m) => m.cm === "loop");
    if (intro && loop && loop.dr > 0) {
      return {
        introEnd: intro.tm + intro.dr,
        loopStart: loop.tm,
        loopLength: loop.dr,
      };
    }
  } catch {
    // Fall through: loop the whole file.
  }
  return { introEnd: 0, loopStart: 0, loopLength: totalFrames };
}

/**
 * A Lottie illustration that plays `intro` once, then repeats `loop`.
 * Decorative: hidden from screen readers. Keeps its space while loading, so
 * nothing jumps.
 */
export function LottieIllustration({
  url,
  width,
  shadow,
}: {
  url: string;
  width: number;
  shadow?: GroundShadow;
}) {
  const height = width * LOTTIE_ASPECT;
  const [loaded, setLoaded] = useState<{ url: string; json: string } | null>(
    null,
  );

  useEffect(() => {
    let alive = true;
    loadLottie(url)
      .then((json) => alive && setLoaded({ url, json }))
      .catch(() => undefined); // No illustration offline; the screen still works.
    return () => {
      alive = false;
    };
  }, [url]);

  const json = loaded?.url === url ? loaded.json : null;

  return (
    <View
      style={{ width, height }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      pointerEvents="none"
    >
      {json ? (
        <Animated.View key={url} entering={FadeIn.duration(250)}>
          <Player json={json} width={width} height={height} shadow={shadow} />
        </Animated.View>
      ) : null}
    </View>
  );
}

function Player({
  json,
  width,
  height,
  shadow,
}: {
  json: string;
  width: number;
  height: number;
  shadow?: GroundShadow;
}) {
  const animation = useMemo(() => Skia.Skottie.Make(json), [json]);
  const segments = useMemo(
    () => readSegments(json, animation.duration() * animation.fps()),
    [json, animation],
  );
  const fps = animation.fps();
  const scale = width / animation.size().width;

  const reduceMotion = useReducedMotion();
  const { introEnd, loopStart, loopLength } = segments;
  // Reduce Motion shows the last intro frame: a complete still by design.
  const frame = useSharedValue(reduceMotion ? introEnd : 0);
  const elapsed = useSharedValue(0);

  const clock = useFrameCallback((info) => {
    const next = elapsed.get() + (info.timeSincePreviousFrame ?? 0);
    elapsed.set(next);
    const f = (next / 1000) * fps;
    frame.set(f < introEnd ? f : loopStart + ((f - loopStart) % loopLength));
  }, false);

  // Wait for the Bloom intro (cold start straight into this screen), then
  // play only while the screen is visible and the app is in the foreground.
  const { interactive } = useIntro();
  const focused = useIsFocused();
  const [appActive, setAppActive] = useState(
    AppState.currentState === "active",
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) =>
      setAppActive(state === "active"),
    );
    return () => sub.remove();
  }, []);

  const playing = !reduceMotion && interactive && focused && appActive;
  useEffect(() => {
    clock.setActive(playing);
  }, [clock, playing]);

  return (
    <Canvas style={{ width, height }}>
      <Group transform={[{ scale }]}>
        {shadow ? (
          <Shadow shadow={shadow} frame={frame} segments={segments} />
        ) : null}
        <Skottie animation={animation} frame={frame} />
      </Group>
    </Canvas>
  );
}

// The shadow fades in with the intro, then breathes once per loop: smaller
// and lighter while the scene floats up, as if it lifted off the ground.
function Shadow({
  shadow,
  frame,
  segments,
}: {
  shadow: GroundShadow;
  frame: SharedValue<number>;
  segments: Segments;
}) {
  const { palette } = usePalette();
  const { introEnd, loopStart, loopLength } = segments;
  const breath = useDerivedValue(() => {
    const f = frame.get();
    if (f < introEnd)
      return { appear: introEnd > 0 ? f / introEnd : 1, lift: 0 };
    const phase = (f - loopStart) / loopLength;
    return { appear: 1, lift: (1 - Math.cos(2 * Math.PI * phase)) / 2 };
  });
  const opacity = useDerivedValue(() => {
    const { appear, lift } = breath.get();
    return appear * (1 - 0.3 * lift);
  });
  const transform = useDerivedValue(() => [
    { scaleX: 1 - 0.1 * breath.get().lift },
  ]);

  return (
    <Group
      origin={{ x: shadow.cx, y: shadow.cy }}
      transform={transform}
      opacity={opacity}
    >
      <Oval
        x={shadow.cx - shadow.rx}
        y={shadow.cy - shadow.ry}
        width={shadow.rx * 2}
        height={shadow.ry * 2}
        color={palette.shadow}
      >
        <BlurMask blur={SHADOW_BLUR} style="normal" />
      </Oval>
    </Group>
  );
}
