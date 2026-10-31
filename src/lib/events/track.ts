import { AppState } from "react-native";

import { apiFetch } from "@/lib/api";
import type {
  AppEvent,
  AppEventData,
  AppEventName,
} from "@/lib/events/catalog";
import { preferences } from "@/lib/storage";
import { uuid } from "@/lib/uuid";

// Sends app events to /api/events, which forwards them to Inngest.
// Fire-and-forget for callers; never blocks the UI. Events wait in a small
// persisted queue, so a first launch offline still reports once online.

const KEYS = { installId: "app.installId", queue: "events.queue" } as const;
const ENDPOINT = "/api/events";
const BATCH = 20;
// Oldest events are dropped beyond this, so the queue can't grow forever.
// Generous: a week of heavy offline use fits.
const MAX_QUEUED = 500;

/** Anonymous, per install; reset by reinstalling. Never linked to a person here. */
export function installId() {
  let id = preferences.get(KEYS.installId);
  if (!id) {
    id = uuid();
    preferences.set(KEYS.installId, id);
  }
  return id;
}

function readQueue(): AppEvent[] {
  try {
    const parsed = JSON.parse(preferences.get(KEYS.queue) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeQueue(queue: AppEvent[]) {
  preferences.set(KEYS.queue, JSON.stringify(queue.slice(-MAX_QUEUED)));
}

let flushing = false;

async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    for (;;) {
      const batch = readQueue().slice(0, BATCH);
      if (batch.length === 0) return;

      const res = await apiFetch(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ events: batch }),
      });
      // 5xx: the server or Inngest is down; 429: too many for now. Keep the
      // batch for the next try.
      if (res.status >= 500 || res.status === 429) return;
      // 2xx is delivered; other 4xx will never succeed (malformed), so drop it too.
      const sent = new Set(batch.map((e) => e.id));
      writeQueue(readQueue().filter((e) => !sent.has(e.id)));
    }
  } catch {
    // Offline or no server reachable: keep everything, retry later.
  } finally {
    flushing = false;
  }
}

// Retry whenever the app comes back to the foreground, and once at startup
// for anything left from a previous session.
AppState.addEventListener("change", (state) => {
  if (state === "active") void flush();
});
setTimeout(() => void flush(), 3000);

export function track<N extends AppEventName>(name: N, data: AppEventData[N]) {
  try {
    const event: AppEvent<N> = {
      id: uuid(),
      name,
      data: {
        ...data,
        installId: installId(),
        sentAt: new Date().toISOString(),
      },
    };
    writeQueue([...readQueue(), event as AppEvent]);
  } catch {
    // Tracking must never break the app.
    return;
  }
  void flush();
}
