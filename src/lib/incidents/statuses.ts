import { useAuth } from "@clerk/expo";
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { apiFetch } from "@/lib/api";
import { useGetToken } from "@/lib/auth/use-get-token";
import { listPending, subscribePending } from "@/lib/incidents/analysis-queue";
import {
  SERVER_INCIDENT_STATUSES,
  type ServerIncidentStatus,
} from "@/lib/reports/model";

// For the Incidents list's status filters: where each sent incident stands
// on the server (asked again whenever the list is shown), and which ones
// are queued on this device. Without an answer (offline, signed out) sent
// incidents are just "sent".

export function useIncidentStatuses(): Record<
  string,
  ServerIncidentStatus
> | null {
  const { isSignedIn } = useAuth();
  const getToken = useGetToken();
  const [statuses, setStatuses] = useState<Record<
    string,
    ServerIncidentStatus
  > | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!isSignedIn) return;
      let alive = true;
      void (async () => {
        const token = await getToken();
        if (!token) return;
        try {
          const response = await apiFetch("/api/incidents/statuses", {
            headers: { Authorization: `Bearer ${token}` },
          });
          if (!response.ok) return;
          const body = (await response.json()) as {
            statuses?: Record<string, unknown>;
          };
          const clean = Object.fromEntries(
            Object.entries(body.statuses ?? {}).filter(
              (e): e is [string, ServerIncidentStatus] =>
                (SERVER_INCIDENT_STATUSES as readonly unknown[]).includes(e[1]),
            ),
          );
          if (alive) setStatuses(clean);
        } catch {
          // Keep what's shown; the filters fall back to "sent".
        }
      })();
      return () => {
        alive = false;
      };
    }, [getToken, isSignedIn]),
  );

  return isSignedIn ? statuses : null;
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
