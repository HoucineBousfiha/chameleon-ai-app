// The Bloom intro runs on one clock that every piece reads: the organic
// background (facets → blobs, flying pupil), the brand lockup (facets regrow,
// wordmark wipe) and the screen content (staggered rise). The first
// OrganicBackground to mount drives the clock; nothing is a separate overlay,
// so the splash and the destination screen can never disagree.
// Spec: design/splash/BLOOM-SPEC.md.

import * as SplashScreen from "expo-splash-screen";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";

import {
  BLOOM_TIMELINE,
  INTRO_DONE,
  MAX_REVEAL_SLOTS,
} from "@/components/splash/bloom-config";
import { easeOutQuint, progress } from "@/components/splash/bloom-geometry";
import { launchedForCapture } from "@/lib/fast-access/launch";

// Keep the native splash up until the first screen has drawn the identical frame.
SplashScreen.preventAutoHideAsync();

// If no screen takes over the native splash by then (a cold start straight into
// a screen without the organic background), drop the intro and show the app.
const NATIVE_SPLASH_TIMEOUT = 1000;
// Opened by a shortcut for the camera: the camera screen ends the splash the
// moment it draws. This only covers a camera that never shows up.
const CAPTURE_SPLASH_TIMEOUT = 3000;

/** Where the lockup's pupil sits, in window coordinates. */
export type PupilTarget = { x: number; y: number; size: number };

type IntroContextValue = {
  /** ms since the first frame of the intro, or INTRO_DONE when nothing is playing. */
  time: SharedValue<number>;
  /** Fixed for this cold start: false when Reduce Motion is on. */
  playing: boolean;
  nativeSplashHidden: SharedValue<boolean>;
  pupilTarget: SharedValue<PupilTarget | null>;
  /** False until the pupil hand-off, so nothing half-visible takes a tap. */
  interactive: boolean;
  /** The first caller drives the clock. Idempotent per id. */
  claimClock: (id: string) => boolean;
  surfaceReady: () => void;
  /**
   * The camera screen drew its first frame. On a cold start for the camera
   * (a shortcut), this alone ends the splash: Home, underneath, doesn't.
   */
  captureReady: () => void;
  handOffReached: () => void;
  finish: () => void;
};

const IntroContext = createContext<IntroContextValue | null>(null);

export function IntroProvider({ children }: { children: ReactNode }) {
  const reduceMotion = useReducedMotion();
  // No intro when a shortcut opened the app for the camera: every frame
  // before the camera is a frame lost (src/lib/fast-access/launch.ts).
  const [playing] = useState(!reduceMotion && !launchedForCapture);
  const time = useSharedValue(playing ? 0 : INTRO_DONE);
  const nativeSplashHidden = useSharedValue(false);
  const pupilTarget = useSharedValue<PupilTarget | null>(null);
  const [interactive, setInteractive] = useState(!playing);
  const clockOwner = useRef<string | null>(null);

  const hideNativeSplash = useCallback(() => {
    if (nativeSplashHidden.get()) return;
    // With motion, our first frame is identical to the native splash, so swap
    // instantly. With Reduce Motion, cross-fade into the resting screen.
    SplashScreen.setOptions(
      playing || launchedForCapture
        ? { duration: 0, fade: false }
        : { duration: BLOOM_TIMELINE.reducedMotionFade, fade: true },
    );
    SplashScreen.hide();
    nativeSplashHidden.set(true);
  }, [nativeSplashHidden, playing]);

  const finish = useCallback(() => {
    time.set(INTRO_DONE);
    setInteractive(true);
  }, [time]);

  useEffect(() => {
    const id = setTimeout(
      () => {
        if (!clockOwner.current) finish();
        hideNativeSplash();
      },
      launchedForCapture ? CAPTURE_SPLASH_TIMEOUT : NATIVE_SPLASH_TIMEOUT,
    );
    return () => clearTimeout(id);
  }, [finish, hideNativeSplash]);

  const claimClock = useCallback((id: string) => {
    clockOwner.current ??= id;
    return clockOwner.current === id;
  }, []);

  // Home draws first, under the camera: it must not reveal itself.
  const surfaceReady = useCallback(() => {
    if (!launchedForCapture) hideNativeSplash();
  }, [hideNativeSplash]);

  const captureReady = useCallback(() => {
    finish();
    hideNativeSplash();
  }, [finish, hideNativeSplash]);

  const handOffReached = useCallback(() => setInteractive(true), []);

  const value = useMemo(
    () => ({
      time,
      playing,
      nativeSplashHidden,
      pupilTarget,
      interactive,
      claimClock,
      surfaceReady,
      captureReady,
      handOffReached,
      finish,
    }),
    [
      time,
      playing,
      nativeSplashHidden,
      pupilTarget,
      interactive,
      claimClock,
      surfaceReady,
      captureReady,
      handOffReached,
      finish,
    ],
  );

  return <IntroContext value={value}>{children}</IntroContext>;
}

export function useIntro() {
  const context = use(IntroContext);
  if (!context) throw new Error("useIntro must be used inside IntroProvider");
  return context;
}

/**
 * Staggered rise for a block of content: slot 0 first, top to bottom. At rest
 * (no intro playing) the block is simply visible.
 */
export function useIntroReveal(slot: number) {
  const { time } = useIntro();
  const start =
    BLOOM_TIMELINE.contentStart +
    Math.min(slot, MAX_REVEAL_SLOTS) * BLOOM_TIMELINE.contentStagger;
  return useAnimatedStyle(() => {
    const e = easeOutQuint(
      progress(time.get(), start, BLOOM_TIMELINE.contentDuration),
    );
    return {
      opacity: e,
      transform: [{ translateY: (1 - e) * BLOOM_TIMELINE.contentRise }],
    };
  });
}
