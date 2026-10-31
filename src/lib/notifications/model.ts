// The notification inbox (Settings → Notifications), shared by the app and
// the server (no React Native imports). Each entry is a notification the
// person was sent; like the push itself it carries no incident content,
// only its kind and where it leads (src/lib/push/model.ts).

import type { DocumentKind } from "@/lib/guidance/model";
import { pushUrl, type PushKind } from "@/lib/push/model";

export type InboxNotification = {
  id: string;
  kind: PushKind;
  incidentId: string | null;
  documentKind: DocumentKind | null;
  readAt: string | null;
  createdAt: string;
};

/** The screen it opens, the same as tapping the push. */
export const inboxUrl = (n: InboxNotification) =>
  pushUrl(n.kind, {
    incidentId: n.incidentId ?? undefined,
    documentKind: n.documentKind ?? undefined,
  });

/** Most ids one request may name. */
export const MAX_IDS = 100;

/**
 * The ids a request names: absent means all of them; anything malformed
 * (not a list of short strings, or too many) is null.
 */
export function parseIds(body: unknown): string[] | undefined | null {
  const ids = (typeof body === "object" && body !== null ? body : {}) as {
    ids?: unknown;
  };
  if (ids.ids === undefined) return undefined;
  if (
    !Array.isArray(ids.ids) ||
    ids.ids.length === 0 ||
    ids.ids.length > MAX_IDS ||
    !ids.ids.every(
      (id) => typeof id === "string" && id.length > 0 && id.length <= 200,
    )
  ) {
    return null;
  }
  return ids.ids as string[];
}
