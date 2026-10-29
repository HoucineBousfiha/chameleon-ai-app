import type { TFunction } from "i18next";

import type {
  EvidenceEntry,
  Observation,
  ReportContent,
} from "@/lib/reports/model";

// How report data reads on screen: names, times and the region line, all in
// the current language and locale.

/** 72.4 → "1:12". Digits stay Latin, like the app's other durations. */
export function formatOffset(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** A clock time from the phone (capture metadata), with seconds. */
export function formatClock(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).format(new Date(iso));
}

export function formatDate(iso: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

/** "Video 2", "Photo 1", "Voice note". */
export function evidenceName(
  t: TFunction,
  entry: Pick<EvidenceEntry, "kind" | "index">,
) {
  return t(`report.evidenceName.${entry.kind}`, { index: entry.index });
}

/** "≈ 0:12" (or "≈ 0:12–0:20") inside a recording; null without an offset. */
export function offsetLabel(
  t: TFunction,
  o: Pick<Observation, "startSec" | "endSec">,
) {
  if (o.startSec == null) return null;
  const range =
    o.endSec != null && o.endSec > o.startSec
      ? `${formatOffset(o.startSec)}–${formatOffset(o.endSec)}`
      : formatOffset(o.startSec);
  return t("report.approximately", { time: range });
}

export function evidenceById(report: ReportContent) {
  return new Map(report.evidence.map((e) => [e.evidenceId, e]));
}

/** "spk_2" → 2; anything else → null. */
export function speakerIndex(label: string | null) {
  const match = label ? /(\d+)$/.exec(label) : null;
  return match ? Number(match[1]) : null;
}
