import { useSyncExternalStore } from "react";

import { apiFetch } from "@/lib/api";
import { inboxUrl, type InboxNotification } from "@/lib/notifications/model";

// The signed-in person's notification inbox (src/server/routes/api/notifications.ts),
// held once for the app: the Settings tab's badge, the Settings row and the
// Notifications screen all read the same copy. Reading and deleting show at
// once and are put back if the server refuses (the call returns false).

type GetToken = () => Promise<string | null>;

export type InboxState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "loaded"; items: InboxNotification[] }
  | { kind: "failed" };

let state: InboxState = { kind: "idle" };
const listeners = new Set<() => void>();

function set(next: InboxState) {
  state = next;
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export function useInbox(): InboxState {
  return useSyncExternalStore(subscribe, () => state);
}

export function useUnreadCount(): number {
  return useSyncExternalStore(subscribe, () =>
    state.kind === "loaded" ? state.items.filter((n) => !n.readAt).length : 0,
  );
}

async function call(
  getToken: GetToken,
  init?: RequestInit,
): Promise<Response | null> {
  const token = await getToken();
  if (!token) return null;
  try {
    const response = await apiFetch("/api/notifications", {
      ...init,
      headers: {
        ...(init?.body ? { "Content-Type": "application/json" } : {}),
        Authorization: `Bearer ${token}`,
      },
    });
    return response.ok ? response : null;
  } catch {
    return null;
  }
}

// A refresh started before a change would bring back what was just changed.
let generation = 0;

/** Reads the inbox again. Keeps what's shown if it fails after a first load. */
export async function refreshInbox(getToken: GetToken): Promise<void> {
  const mine = ++generation;
  if (state.kind !== "loaded") set({ kind: "loading" });
  const response = await call(getToken);
  const body = response
    ? ((await response.json().catch(() => null)) as {
        items?: InboxNotification[];
      } | null)
    : null;
  if (mine !== generation) return;
  if (Array.isArray(body?.items)) set({ kind: "loaded", items: body.items });
  else if (state.kind !== "loaded") set({ kind: "failed" });
}

/** Signed out: nothing of the account stays in memory. */
export function resetInbox() {
  generation++;
  set({ kind: "idle" });
}

/** Changes the list at once; puts it back if the server refuses. */
async function change(
  getToken: GetToken,
  method: "PATCH" | "DELETE",
  ids: string[] | undefined,
  apply: (items: InboxNotification[]) => InboxNotification[],
): Promise<boolean> {
  if (state.kind !== "loaded") return false;
  generation++;
  const before = state.items;
  set({ kind: "loaded", items: apply(before) });
  const ok = await call(getToken, {
    method,
    body: JSON.stringify(ids ? { ids } : {}),
  });
  if (!ok && state.kind === "loaded") {
    // Only what this change touched comes back; later changes stay.
    const touched = new Set(ids ?? before.map((n) => n.id));
    const current = new Map(state.items.map((n) => [n.id, n]));
    set({
      kind: "loaded",
      items: before
        .filter((n) => current.has(n.id) || touched.has(n.id))
        .map((n) => (touched.has(n.id) ? n : current.get(n.id)!)),
    });
  }
  return !!ok;
}

/** Marks some (or, without ids, all) notifications read. */
export function markRead(getToken: GetToken, ids?: string[]) {
  const now = new Date().toISOString();
  const hit = ids && new Set(ids);
  return change(getToken, "PATCH", ids, (items) =>
    items.map((n) =>
      !n.readAt && (!hit || hit.has(n.id)) ? { ...n, readAt: now } : n,
    ),
  );
}

/** Deletes some (or, without ids, all) notifications. */
export function removeNotifications(getToken: GetToken, ids?: string[]) {
  const hit = ids && new Set(ids);
  return change(getToken, "DELETE", ids, (items) =>
    hit ? items.filter((n) => !hit.has(n.id)) : [],
  );
}

/**
 * A push was tapped: the inbox entries leading to the same screen are read
 * too, so the badge doesn't count what the person just opened.
 */
export async function markOpened(getToken: GetToken, url: string) {
  await refreshInbox(getToken);
  if (state.kind !== "loaded") return;
  const ids = state.items
    .filter((n) => !n.readAt && inboxUrl(n) === url)
    .map((n) => n.id);
  if (ids.length > 0) await markRead(getToken, ids);
}
