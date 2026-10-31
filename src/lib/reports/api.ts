import { useAuth } from "@clerk/expo";
import { useCallback, useEffect, useRef, useState } from "react";

import { apiFetch } from "@/lib/api";
import { setIncidentStatus } from "@/lib/incidents/statuses";
import { useServerChanges } from "@/lib/live-updates";
import {
  parseAnalysisView,
  type FollowUpAnswer,
  type IncidentAnalysisView,
} from "@/lib/reports/model";

// The report and its processing status, from the server (PLAN.md: polling
// about every 2 s while it's being prepared, no websockets), and at once
// when a notification arrives or the app comes back (live-updates.ts).

const POLL_MS = 2000;

export type AnalysisState =
  | { kind: "loading" }
  | { kind: "signed-out" }
  /** The server has no copy (never sent, or sent before uploads existed). */
  | { kind: "not-sent" }
  /** Couldn't reach the server or read its answer. */
  | { kind: "unavailable" }
  | { kind: "loaded"; view: IncidentAnalysisView };

type GetToken = () => Promise<string | null>;

async function authorized(
  getToken: GetToken,
  path: string,
  init: RequestInit = {},
) {
  const token = await getToken();
  if (!token) return null;
  return apiFetch(path, {
    ...init,
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`,
    },
  });
}

export async function fetchAnalysis(
  getToken: GetToken,
  incidentId: string,
): Promise<AnalysisState> {
  try {
    const response = await authorized(getToken, `/api/incidents/${incidentId}`);
    if (!response) return { kind: "signed-out" };
    if (response.status === 404) return { kind: "not-sent" };
    if (!response.ok) return { kind: "unavailable" };
    const view = parseAnalysisView(await response.json());
    return view ? { kind: "loaded", view } : { kind: "unavailable" };
  } catch {
    return { kind: "unavailable" };
  }
}

const isRunning = (view: IncidentAnalysisView) =>
  (view.status === "queued" || view.status === "processing") && !view.stalled;

/** The incident's analysis; polls while it's queued or processing. */
export function useIncidentAnalysis(incidentId: string) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const [state, setState] = useState<AnalysisState>({ kind: "loading" });
  const [nonce, setNonce] = useState(0);
  const tokenRef = useRef(getToken);
  useEffect(() => {
    tokenRef.current = getToken;
  }, [getToken]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const load = async () => {
      const next = await fetchAnalysis(() => tokenRef.current(), incidentId);
      if (!alive) return;
      // Home and the Incidents list show the change at once.
      if (next.kind === "loaded") setIncidentStatus(incidentId, next.view.status);
      setState((previous) =>
        // A failed poll keeps what's on screen instead of flashing an error.
        next.kind === "unavailable" && previous.kind === "loaded"
          ? previous
          : next,
      );
      if (
        next.kind === "loaded"
          ? isRunning(next.view)
          : next.kind === "unavailable"
      ) {
        timer = setTimeout(load, POLL_MS);
      }
    };
    void load();
    return () => {
      alive = false;
      if (timer) clearTimeout(timer);
    };
  }, [incidentId, isLoaded, isSignedIn, nonce]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  useServerChanges(refresh);
  const current: AnalysisState =
    isLoaded && !isSignedIn ? { kind: "signed-out" } : state;
  return { state: current, refresh };
}

export async function saveAnswers(
  getToken: GetToken,
  incidentId: string,
  version: number,
  answers: { questionId: string; answer: string }[],
): Promise<FollowUpAnswer[] | null> {
  try {
    const response = await authorized(
      getToken,
      `/api/incidents/${incidentId}/answers`,
      {
        method: "POST",
        body: JSON.stringify({ version, answers }),
      },
    );
    if (!response?.ok) return null;
    const body = (await response.json()) as { answers?: FollowUpAnswer[] };
    return Array.isArray(body.answers) ? body.answers : null;
  } catch {
    return null;
  }
}

/** Removes the server copy of an incident. "not-signed-in": nothing to do. */
export async function deleteServerCopy(
  getToken: GetToken,
  incidentId: string,
): Promise<"deleted" | "not-signed-in" | "failed"> {
  try {
    const response = await authorized(
      getToken,
      `/api/incidents/${incidentId}`,
      {
        method: "DELETE",
      },
    );
    if (!response) return "not-signed-in";
    return response.ok ? "deleted" : "failed";
  } catch {
    return "failed";
  }
}
