import type { SymbolViewProps } from "expo-symbols";

import type { IncidentType } from "@/lib/incidents/model";

// How incidents look in the UI: type labels and icons, durations, dates.

export const INCIDENT_TYPE_LABEL_KEYS = {
  accident: "incident.types.accident",
  theft: "incident.types.theft",
  scam: "incident.types.scam",
  harassment: "incident.types.harassment",
  dispute: "incident.types.dispute",
  property_damage: "incident.types.property_damage",
  other: "incident.types.other",
} as const satisfies Record<IncidentType, string>;

export const INCIDENT_TYPE_ICONS: Record<
  IncidentType,
  SymbolViewProps["name"]
> = {
  accident: { ios: "car.fill", android: "directions_car" },
  theft: { ios: "lock.open.fill", android: "lock_open" },
  scam: { ios: "creditcard.fill", android: "credit_card" },
  harassment: { ios: "exclamationmark.bubble.fill", android: "report" },
  dispute: { ios: "bubble.left.and.bubble.right.fill", android: "forum" },
  property_damage: { ios: "hammer.fill", android: "handyman" },
  other: { ios: "questionmark.circle.fill", android: "help" },
};

/** 83_400 → "01:23". Digits stay Latin in every language. */
export function formatDuration(ms: number) {
  const total = Math.max(0, Math.round(ms / 1000));
  const m = String(Math.floor(total / 60)).padStart(2, "0");
  const s = String(total % 60).padStart(2, "0");
  return `${m}:${s}`;
}

export function formatDateTime(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** With the year: when an incident happened, possibly long ago. */
export function formatFullDateTime(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}
