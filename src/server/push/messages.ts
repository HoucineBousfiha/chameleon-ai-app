import type { AppLanguage } from "@/i18n/languages";
import { ar } from "@/i18n/locales/ar";
import { ary } from "@/i18n/locales/ary";
import { en } from "@/i18n/locales/en";
import { fr } from "@/i18n/locales/fr";
import {
  CHANNEL_OF,
  pushUrl,
  type PushKind,
  type PushTarget,
} from "@/lib/push/model";
import type { StoredPushToken } from "@/server/incidents/store";

// Notification text, from the app's own translation files: each device
// reads it in its app language. Generic by design (src/lib/push/model.ts):
// nothing about the incident itself.

const LOCALES = { en, fr, ar, ary } as const;

export function pushText(kind: PushKind, language: AppLanguage) {
  const strings = (LOCALES[language] ?? en).push[kind];
  return { title: strings.title, body: strings.body };
}

/** One Expo push message, as the push service expects it. */
export type ExpoMessage = {
  to: string;
  title: string;
  body: string;
  data: { kind: PushKind; url: string; incidentId: string | null };
  sound: "default";
  channelId: string;
  priority: "high" | "default";
  /** Replaces an earlier one about the same thing (Android) / thread (iOS). */
  collapseId?: string;
  threadId?: string;
};

export function buildMessages(
  tokens: StoredPushToken[],
  kind: PushKind,
  target: PushTarget,
): ExpoMessage[] {
  const url = pushUrl(kind, target);
  return tokens.map((t) => {
    const { title, body } = pushText(kind, t.language);
    const group = target.incidentId ?? kind;
    return {
      to: t.token,
      title,
      body,
      data: { kind, url, incidentId: target.incidentId ?? null },
      sound: "default",
      channelId: CHANNEL_OF[kind],
      priority: kind.endsWith("_failed") ? "default" : "high",
      collapseId: `${group}:${kind.split("_")[0]}`,
      threadId: group,
    };
  });
}
