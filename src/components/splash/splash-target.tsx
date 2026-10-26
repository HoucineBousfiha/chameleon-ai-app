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
import type { HostInstance } from "react-native";

// Where the splash pupil should land, in window coordinates.
export type SplashTarget = { cx: number; cy: number; size: number };

type SplashContextValue = {
  getTarget: () => SplashTarget | null;
  setTarget: (target: SplashTarget | null) => void;
  isSplashDone: boolean;
  markSplashDone: () => void;
};

const SplashContext = createContext<SplashContextValue | null>(null);

export function SplashProvider({ children }: { children: ReactNode }) {
  const target = useRef<SplashTarget | null>(null);
  const [isSplashDone, setSplashDone] = useState(false);

  const getTarget = useCallback(() => target.current, []);
  const setTarget = useCallback((next: SplashTarget | null) => {
    target.current = next;
  }, []);
  const markSplashDone = useCallback(() => setSplashDone(true), []);

  const value = useMemo(
    () => ({ getTarget, setTarget, isSplashDone, markSplashDone }),
    [getTarget, setTarget, isSplashDone, markSplashDone],
  );

  return <SplashContext value={value}>{children}</SplashContext>;
}

export function useSplash() {
  const context = use(SplashContext);
  if (!context) throw new Error("useSplash must be used inside SplashProvider");
  return context;
}

/**
 * Marks a circular view (the Home Record button) as the place the splash
 * pupil flies to. Spread the result onto that view, and keep the view at
 * opacity 0 until `isSplashDone` so the pupil lands on an empty spot.
 */
export function useSplashTarget() {
  const { setTarget } = useSplash();
  const ref = useRef<HostInstance>(null);

  const onLayout = useCallback(() => {
    ref.current?.measureInWindow((x, y, width, height) => {
      setTarget({ cx: x + width / 2, cy: y + height / 2, size: Math.min(width, height) });
    });
  }, [setTarget]);

  useEffect(() => () => setTarget(null), [setTarget]);

  return { ref, onLayout };
}
