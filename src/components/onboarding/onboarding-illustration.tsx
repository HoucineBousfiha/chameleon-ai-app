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
} from "react-native-reanimated";

import { useIntro } from "@/components/splash/intro";
import { appFileUrl } from "@/lib/imagekit";
import { usePalette, type Scheme } from "@/theme/use-palette";

// Lottie files from design/onboarding/illustrations, hosted in ImageKit.
// Each has an `intro` marker (played once) and a `loop` marker (repeated).
export type IllustrationName = "capture" | "guide";

const FILES: Record<IllustrationName, string> = {
  capture: "intro-capture",
  guide: "intro-guide",
};

// Ground shadow under each scene, in Lottie px: centre, half-width, half-height.
// Sits just below the lowest element (the phone's shield / the checklist card).
const SHADOWS: Record<
  IllustrationName,
  { cx: number; cy: number; rx: number; ry: number }
> = {
  capture: { cx: 280, cy: 402, rx: 96, ry: 9 },
  guide: { cx: 280, cy: 420, rx: 150, ry: 7 },
};
const SHADOW_BLUR = 8;

// The Lottie canvas: 560 × 440 px. Height = width × ILLUSTRATION_ASPECT.
export const ILLUSTRATION_ASPECT = 440 / 560;

const urlFor = (name: IllustrationName, scheme: Scheme) =>
  appFileUrl(`/app-assets/onboarding/${FILES[name]}-${scheme}.json`);

// One request per file per app run. Failures are forgotten so a later mount retries.
const cache = new Map<string, Promise<string>>();

function load(url: string) {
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

/** Starts downloading both onboarding illustrations, so they are ready when their screens open. */
export function prefetchOnboardingIllustrations(scheme: Scheme) {
  (Object.keys(FILES) as IllustrationName[]).forEach((name) => {
    load(urlFor(name, scheme)).catch(() => undefined);
  });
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
 * The animated illustration at the top of an intro screen. Decorative: hidden
 * from screen readers. Keeps its space while loading, so nothing jumps.
 */
export function OnboardingIllustration({
  name,
  width,
}: {
  name: IllustrationName;
  width: number;
}) {
  const { scheme } = usePalette();
  const height = width * ILLUSTRATION_ASPECT;
  const url = urlFor(name, scheme);
  const [loaded, setLoaded] = useState<{ url: string; json: string } | null>(
    null,
  );

  useEffect(() => {
    let alive = true;
    load(url)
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
          <Player name={name} json={json} width={width} height={height} />
        </Animated.View>
      ) : null}
    </View>
  );
}

function Player({
  name,
  json,
  width,
  height,
}: {
  name: IllustrationName;
  json: string;
  width: number;
  height: number;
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

  // The shadow fades in with the intro, then breathes once per loop: smaller
  // and lighter while the scene floats up, as if it lifted off the ground.
  const { palette } = usePalette();
  const shadow = SHADOWS[name];
  const breath = useDerivedValue(() => {
    const f = frame.get();
    if (f < introEnd)
      return { appear: introEnd > 0 ? f / introEnd : 1, lift: 0 };
    const phase = (f - loopStart) / loopLength;
    return { appear: 1, lift: (1 - Math.cos(2 * Math.PI * phase)) / 2 };
  });
  const shadowOpacity = useDerivedValue(() => {
    const { appear, lift } = breath.get();
    return appear * (1 - 0.3 * lift);
  });
  const shadowTransform = useDerivedValue(() => [
    { scaleX: 1 - 0.1 * breath.get().lift },
  ]);

  return (
    <Canvas style={{ width, height }}>
      <Group transform={[{ scale }]}>
        <Group
          origin={{ x: shadow.cx, y: shadow.cy }}
          transform={shadowTransform}
          opacity={shadowOpacity}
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
        <Skottie animation={animation} frame={frame} />
      </Group>
    </Canvas>
  );
}
