import {
  BlurMask,
  Canvas,
  Circle,
  Path,
  usePathValue,
} from "@shopify/react-native-skia";
import { useIsFocused } from "expo-router";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { AppState, StyleSheet, View, type HostInstance } from "react-native";
import {
  interpolateColor,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import {
  BLOOM_END,
  BLOOM_TIMELINE as T,
  FLOW_OPACITY,
  INTRO_DONE,
  INTRO_END,
} from "@/components/splash/bloom-config";
import {
  blobTargets,
  buildMorphPath,
  easeInOutCubic,
  easeInOutQuint,
  easeOutCubic,
  prepareFacets,
  progress,
  splashMarkFrame,
  type BlobTarget,
  type FacetShape,
} from "@/components/splash/bloom-geometry";
import { useIntro, type PupilTarget } from "@/components/splash/intro";
import type { LaunchFlow } from "@/lib/launch/launch-flow";
import { usePalette } from "@/theme/use-palette";

type Layout = { x: number; y: number; width: number; height: number };

/**
 * The soft, slowly drifting shapes behind the language picker and Home. On a
 * cold start the first one to mount also plays the Bloom intro: it starts as
 * the logo (identical to the native splash), then the facets swell into these
 * shapes and the pupil flies to the screen's lockup.
 */
export function OrganicBackground({ flow }: { flow: LaunchFlow }) {
  const intro = useIntro();
  const { palette } = usePalette();
  const id = useId();
  const [drivesIntro] = useState(() => intro.claimClock(id));
  const playsIntro = drivesIntro && intro.playing;

  const ref = useRef<HostInstance>(null);
  const [layout, setLayout] = useState<Layout | null>(null);

  // This background's own clock. It starts at the resting state unless it plays the intro.
  const time = useSharedValue(playsIntro ? 0 : BLOOM_END);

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

  const { time: introTime, nativeSplashHidden, handOffReached, finish } = intro;
  const handOffSent = useSharedValue(false);

  const frame = useFrameCallback((info) => {
    // Hold the first frame (the logo) until the native splash is gone.
    if (playsIntro && !nativeSplashHidden.get()) return;
    const next = time.get() + (info.timeSincePreviousFrame ?? 0);
    time.set(next);
    if (!playsIntro || introTime.get() === INTRO_DONE) return;
    if (next < INTRO_END) {
      introTime.set(next);
      if (next >= T.pupilHandOff && !handOffSent.get()) {
        handOffSent.set(true);
        scheduleOnRN(handOffReached);
      }
    } else {
      scheduleOnRN(finish);
    }
  }, false);

  // Reduce Motion: the shapes stay still. Otherwise drift only while visible.
  const animate = layout !== null && focused && appActive && intro.playing;
  useEffect(() => {
    frame.setActive(animate);
  }, [frame, animate]);

  // Two frames after layout, Skia has drawn the logo: take over from the native splash.
  const { surfaceReady } = intro;
  useEffect(() => {
    if (!layout) return;
    let second = 0;
    const first = requestAnimationFrame(() => {
      second = requestAnimationFrame(surfaceReady);
    });
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
    };
  }, [layout, surfaceReady]);

  const shapes = useMemo(() => {
    if (!layout) return null;
    return {
      facets: prepareFacets(layout.width, layout.height),
      targets: blobTargets(flow, layout.width, layout.height),
    };
  }, [layout, flow]);

  return (
    <View
      ref={ref}
      style={[StyleSheet.absoluteFill, { backgroundColor: palette.canvas }]}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={() => {
        ref.current?.measureInWindow((x, y, width, height) =>
          setLayout({ x, y, width, height }),
        );
      }}
    >
      {layout && shapes ? (
        <Canvas style={StyleSheet.absoluteFill}>
          {shapes.facets.map((facet, i) => (
            <Blob
              key={i}
              index={i}
              facet={facet}
              target={shapes.targets[i]}
              time={time}
              logo={palette.logo}
              tint={palette.bloom.tints[i]}
              finalOpacity={palette.bloom.opacity * FLOW_OPACITY[flow]}
              finalBlur={palette.bloom.blur}
            />
          ))}
          {playsIntro ? (
            <FlyingPupil
              layout={layout}
              flow={flow}
              color={palette.logo}
              target={intro.pupilTarget}
              time={introTime}
            />
          ) : null}
        </Canvas>
      ) : null}
    </View>
  );
}

type BlobProps = {
  index: number;
  facet: FacetShape;
  target: BlobTarget;
  time: SharedValue<number>;
  logo: string;
  tint: string;
  finalOpacity: number;
  finalBlur: number;
};

function Blob({
  index,
  facet,
  target,
  time,
  logo,
  tint,
  finalOpacity,
  finalBlur,
}: BlobProps) {
  const start =
    T.facetStart +
    (T.facetOrder as readonly number[]).indexOf(index) * T.facetStagger;

  const path = usePathValue((builder) => {
    "worklet";
    const t = time.get();
    const p = progress(t, start, T.facetDuration);
    buildMorphPath(builder, facet, target, t, p, easeInOutCubic(p));
  });

  // Colour, opacity and blur all follow the same curve: logo facet → soft tint.
  const curve = useDerivedValue(() =>
    easeOutCubic(progress(time.get(), start, T.facetDuration)),
  );
  const color = useDerivedValue(() =>
    interpolateColor(curve.get(), [0, 1], [logo, tint]),
  );
  const opacity = useDerivedValue(() => 1 + (finalOpacity - 1) * curve.get());
  // A zero sigma is not a valid blur; this is invisible and keeps the filter alive.
  const blur = useDerivedValue(() =>
    Math.max(0.01, finalBlur * Math.pow(curve.get(), 1.3)),
  );

  return (
    <Path path={path} color={color} opacity={opacity}>
      <BlurMask blur={blur} style="normal" />
    </Path>
  );
}

type FlyingPupilProps = {
  layout: Layout;
  flow: LaunchFlow;
  color: string;
  target: SharedValue<PupilTarget | null>;
  time: SharedValue<number>;
};

// Everything inside <Canvas> renders through Skia's own reconciler, where React
// context (useIntro) is not available: pass values in as props.

/** The pupil lifts, then glides from the splash eye to the lockup's eye, where the lockup takes over. */
function FlyingPupil({ layout, flow, color, target, time }: FlyingPupilProps) {
  const from = splashMarkFrame(layout.width, layout.height).pupil;
  // Used only if the screen never registered its lockup.
  const fallback =
    flow === "first"
      ? { x: layout.width / 2, y: layout.height * 0.14, size: 14 }
      : { x: 36, y: layout.height * 0.1, size: 9 };

  const geometry = useDerivedValue(() => {
    const t = time.get();
    const landing = target.get();
    const to = landing
      ? { x: landing.x - layout.x, y: landing.y - layout.y, size: landing.size }
      : fallback;
    const lift =
      1 +
      T.pupilLiftAmount *
        Math.sin(Math.PI * progress(t, T.pupilLiftStart, T.pupilLiftDuration));
    const m = easeInOutQuint(
      progress(t, T.pupilFlightStart, T.pupilFlightDuration),
    );
    return {
      x: from.x + (to.x - from.x) * m,
      y: from.y + (to.y - from.y) * m,
      r: (from.size * lift + (to.size - from.size * lift) * m) / 2,
      visible: t < T.pupilHandOff,
    };
  });

  const cx = useDerivedValue(() => geometry.get().x);
  const cy = useDerivedValue(() => geometry.get().y);
  const r = useDerivedValue(() => geometry.get().r);
  const opacity = useDerivedValue(() => (geometry.get().visible ? 1 : 0));

  return <Circle cx={cx} cy={cy} r={r} color={color} opacity={opacity} />;
}
