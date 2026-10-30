import { useAuth } from "@clerk/expo";
import { useCallback, useEffect, useRef } from "react";

/**
 * Clerk's `getToken`, as a function that keeps its identity across renders.
 * Clerk hands out a new `getToken` on every render, so an effect that lists
 * it as a dependency runs again each time (and loops if it sets state).
 * This one always calls the latest.
 */
export function useGetToken(): () => Promise<string | null> {
  const { getToken } = useAuth();
  const latest = useRef(getToken);
  useEffect(() => {
    latest.current = getToken;
  }, [getToken]);
  return useCallback(() => latest.current(), []);
}
