// Push notifications: what the server can send and where a tap leads.
// Shared by the app and the server (no React Native imports).
//
// Privacy rule: a notification passes through Apple, Google and Expo and
// shows on the lock screen, so it never carries incident content (no
// summary, place, type or names). It says that something is ready, in the
// person's language; opening it leads to the screen, behind the evidence
// lock like everything else.

import type { DocumentKind } from "@/lib/guidance/model";

export const PUSH_KINDS = [
  "report_ready",
  "report_updated",
  "report_failed",
  "plan_ready",
  "plan_failed",
  "document_ready",
  "document_failed",
  "recovery_changed",
] as const;
export type PushKind = (typeof PUSH_KINDS)[number];

/** Android channels: people can mute one without the other. */
export const PUSH_CHANNELS = ["reports", "security"] as const;
export type PushChannel = (typeof PUSH_CHANNELS)[number];

export const CHANNEL_OF: Record<PushKind, PushChannel> = {
  report_ready: "reports",
  report_updated: "reports",
  report_failed: "reports",
  plan_ready: "reports",
  plan_failed: "reports",
  document_ready: "reports",
  document_failed: "reports",
  recovery_changed: "security",
};

export type PushTarget = {
  incidentId?: string;
  documentKind?: DocumentKind;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DOCUMENT_KINDS = [
  "statement",
  "timeline",
  "complaint",
  "evidence_checklist",
  "insurance_checklist",
];

/** The screen a notification opens (an app route, never a web link). */
export function pushUrl(kind: PushKind, target: PushTarget): string {
  const id = target.incidentId;
  switch (kind) {
    case "report_ready":
    case "report_updated":
    case "report_failed":
      return `/incident/${id}/report`;
    case "plan_ready":
    case "plan_failed":
      return `/incident/${id}/guidance`;
    case "document_ready":
    case "document_failed":
      return `/incident/${id}/document/${target.documentKind}`;
    case "recovery_changed":
      return "/settings/protection";
  }
}

/**
 * Whether a link from a notification is one the app opens. Anything else
 * (an altered payload, an unknown screen) is ignored.
 */
export function isAllowedPushUrl(url: unknown): url is string {
  if (typeof url !== "string" || url.length > 200) return false;
  if (url === "/settings/protection" || url === "/settings/plan") return true;
  const m = /^\/incident\/([^/]+)\/(report|guidance|document\/([a-z_]+))$/.exec(url);
  if (!m || !UUID.test(m[1])) return false;
  return m[3] === undefined || DOCUMENT_KINDS.includes(m[3]);
}

/** Expo push tokens, as the app reports them. */
export const EXPO_PUSH_TOKEN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,200}\]$/;
