import { useCallback, useEffect, useState } from "react";

import { apiFetch } from "@/lib/api";

// The signed-in person's account preferences, kept on the server
// (src/server/routes/api/account/preferences.ts) so they apply on every device.

type GetToken = () => Promise<string | null>;

export type ReadyEmailsState =
  | { kind: "loading" }
  | { kind: "loaded"; on: boolean }
  | { kind: "unavailable" };

async function call(getToken: GetToken, init?: RequestInit): Promise<boolean | null> {
  const token = await getToken();
  if (!token) return null;
  try {
    const response = await apiFetch("/api/account/preferences", {
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${token}`,
      },
    });
    if (!response.ok) return null;
    const body = (await response.json()) as { readyEmails?: unknown };
    return typeof body.readyEmails === "boolean" ? body.readyEmails : null;
  } catch {
    return null;
  }
}

/**
 * "Report ready" emails when notifications can't reach a device. `set`
 * shows the change at once and puts it back if saving fails (returns
 * false). `getToken` must keep its identity across renders (useGetToken).
 */
export function useReadyEmails(getToken: GetToken, signedIn: boolean) {
  const [state, setState] = useState<ReadyEmailsState>({ kind: "loading" });

  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    void call(getToken).then((on) => {
      if (alive) setState(on === null ? { kind: "unavailable" } : { kind: "loaded", on });
    });
    return () => {
      alive = false;
    };
  }, [getToken, signedIn]);

  const set = useCallback(
    async (on: boolean) => {
      setState({ kind: "loaded", on });
      const saved = await call(getToken, {
        method: "PUT",
        body: JSON.stringify({ readyEmails: on }),
      });
      if (saved === null) {
        setState({ kind: "loaded", on: !on });
        return false;
      }
      return true;
    },
    [getToken],
  );

  return { state, set };
}
