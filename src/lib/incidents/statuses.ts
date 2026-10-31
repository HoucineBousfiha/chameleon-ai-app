import { useAuth } from "@clerk/expo";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import { apiFetch } from "@/lib/api";
import { useGetToken } from "@/lib/auth/use-get-token";
import { listPending, subscribePending } from "@/lib/incidents/analysis-queue";
import { useServerChanges } from "@/lib/live-updates";
import {
  SERVER_INCIDENT_STATUSES,
  type ServerIncidentStatus,
} from "@/lib/reports/model";

// Where each sent incident stands on the server, shared by every screen
// that shows it (Home's recent incidents, the Incidents tab, filters): one
// store, so a change seen anywhere shows everywhere at once. It's asked
// whenever such a screen is shown, every few seconds while an incident is
// still being prepared, and at once when a notification arrives or the app
// comes back (live-updates.ts). An incident's own page, which polls its
// report, also writes what it learns here (setIncidentStatus). Without an
// answer (offline, signed out) sent incidents are just "sent".

const POLL_MS = 3000;

type Statuses = Record<string, ServerIncidentStatus>;

let current: Statuses | null = null;
const listeners = new Set<() => void>();

function publish(next: Statuses) {
  if (current && sameStatuses(current, next)) return;
  current = next;
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** What a screen learned about one incident (its report's status). */
export function setIncidentStatus(id: string, status: ServerIncidentStatus) {
  if (current?.[id] === status) return;
  publish({ ...current, [id]: status });
}

/** Forgets every status (sign-out: they belong to that account). */
export function clearIncidentStatuses() {
  current = null;
  listeners.forEach((l) => l());
}

const inProgress = (status: ServerIncidentStatus) =>
  status === "uploading" || status === "queued" || status === "processing";

// One request at a time, however many screens ask.
let inFlight: Promise<Statuses | null> | null = null;

function fetchStatuses(getToken: () => Promise<string | null>) {
  inFlight ??= (async () => {
    try {
      const token = await getToken();
      if (!token) return null;
      const response = await apiFetch("/api/incidents/statuses", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) return null;
      const body = (await response.json()) as {
        statuses?: Record<string, unknown>;
      };
      const clean = Object.fromEntries(
        Object.entries(body.statuses ?? {}).filter(
          (e): e is [string, ServerIncidentStatus] =>
            (SERVER_INCIDENT_STATUSES as readonly unknown[]).includes(e[1]),
        ),
      );
      publish(clean);
      return clean;
    } catch {
      // Keep what's shown; rows fall back to "sent".
      return null;
    } finally {
      inFlight = null;
    }
  })();
  return inFlight;
}

export function useIncidentStatuses(): Statuses | null {
  const { isSignedIn } = useAuth();
  const getToken = useGetToken();
  const statuses = useSyncExternalStore(subscribe, () => current);
  const [nonce, setNonce] = useState(0);
  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  useServerChanges(refresh);

  useEffect(() => {
    if (isSignedIn === false) clearIncidentStatuses();
  }, [isSignedIn]);

  useFocusEffect(
    useCallback(() => {
      if (!isSignedIn) return;
      let alive = true;
      let timer: ReturnType<typeof setTimeout> | null = null;
      const load = async () => {
        const next = await fetchStatuses(getToken);
        if (!alive) return;
        // Still being prepared: ask again soon (also after a failed ask).
        const known = next ?? current;
        if (known && Object.values(known).some(inProgress)) {
          timer = setTimeout(load, POLL_MS);
        }
      };
      void load();
      return () => {
        alive = false;
        if (timer) clearTimeout(timer);
      };
      // nonce: a server change asks again while the screen is shown.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [getToken, isSignedIn, nonce]),
  );

  return isSignedIn ? statuses : null;
}

function sameStatuses(a: Statuses, b: Statuses) {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((k) => a[k] === b[k]);
}

/** Incidents queued on this device (offline, or waiting for Wi-Fi). */
export function useWaitingIds(): ReadonlySet<string> {
  const [ids, setIds] = useState<ReadonlySet<string>>(new Set());
  useEffect(() => {
    const load = () =>
      void listPending().then(
        (list) => setIds(new Set(list.map((p) => p.incidentId))),
        () => {},
      );
    load();
    return subscribePending(load);
  }, []);
  return ids;
}
