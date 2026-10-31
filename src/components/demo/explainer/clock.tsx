import { createContext, useContext, type ReactNode } from "react";
import type { SharedValue } from "react-native-reanimated";

// The chapter clock: milliseconds since the current chapter started. The
// player advances it every frame; everything on the stage reads it, so a
// chapter is a script that replays identically (and Reduce Motion simply
// sets it to the end).

const ClockContext = createContext<SharedValue<number> | null>(null);

export function ClockProvider({
  t,
  children,
}: {
  t: SharedValue<number>;
  children: ReactNode;
}) {
  return <ClockContext.Provider value={t}>{children}</ClockContext.Provider>;
}

export function useClock() {
  const t = useContext(ClockContext);
  if (!t) throw new Error("useClock outside a <ClockProvider>");
  return t;
}
