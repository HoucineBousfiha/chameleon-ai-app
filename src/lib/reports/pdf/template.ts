import type { TFunction } from "i18next";

import { LANGUAGES, type AppLanguage } from "@/i18n/languages";
import { markSvg, wordmarkSvg } from "@/lib/brand/logo-svg";
import { isDated } from "@/lib/incidents/model";
import {
  INCIDENT_TYPE_LABEL_KEYS,
  formatDuration,
} from "@/lib/incidents/presentation";
import { countryName, flagOf } from "@/lib/region/country-names";
import {
  momentClock,
  type EvidenceEntry,
  type Observation,
  type ReportContent,
} from "@/lib/reports/model";
import {
  evidenceName,
  formatClock,
  formatDate,
  formatOffset,
  speakerIndex,
} from "@/lib/reports/presentation";
import { light as C } from "@/theme/brand-palette";

// The exported report (PDF), as one HTML document rendered by the device's
// web view (expo-print), which shapes Arabic and lays out RTL correctly.
// Same order and identity as the report screen, plus what a document needs:
// a header with the reference and dates, and an evidence & integrity
// appendix with each file's SHA-256 fingerprint taken at capture. Labels
// follow the app language; generated text keeps the report's own language
// and direction (dir="auto"). No guidance: the report only.

export type PdfEvidenceFile = {
  id: string;
  sha256: string;
  sizeBytes: number;
};

export type PdfInput = {
  report: ReportContent;
  t: TFunction;
  /** App language: labels, dates and page direction. */
  language: AppLanguage;
  incidentId: string;
  occurredAt: string;
  city: string | null;
  /** The originals on this device (fingerprints and sizes). */
  files: PdfEvidenceFile[];
  /** data: URIs, by observation id (key-moment frames) or `photo:<evidence id>`. */
  images: Record<string, string>;
  exportedAt: Date;
};

const esc = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/** Generated text: its own direction, whatever the page's. */
const auto = (value: string, tag = "p", cls = "") =>
  `<${tag} dir="auto"${cls ? ` class="${cls}"` : ""}>${esc(value)}</${tag}>`;

function styles(rtl: boolean) {
  const start = rtl ? "right" : "left";
  return `
  @page { size: A4; margin: 34px 30px 40px; }
  * { box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  body {
    font-family: -apple-system, "SF Pro Text", "Helvetica Neue", Roboto, "Noto Sans", "Geeza Pro", "Noto Naskh Arabic", "Noto Sans Arabic", sans-serif;
    color: ${C.ink}; font-size: 10.5px; line-height: 1.5;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
  }
  p { margin: 0; }
  h2 { font-size: 14px; margin: 0 0 8px; color: ${C.ink}; }
  h3 { font-size: 11px; margin: 0 0 6px; color: ${C.ink}; }
  .muted { color: ${C.muted}; }
  .small { font-size: 9px; }
  .section { margin-top: 18px; padding-top: 14px; border-top: 1px solid ${C.line}; }
  .avoid { break-inside: avoid; page-break-inside: avoid; }
  .card { border: 1px solid ${C.line}; border-radius: 10px; padding: 10px 12px; background: #fff; }
  .soft { background: #EEF3FE; border-radius: 10px; padding: 10px 12px; }
  .pill { display: inline-block; font-size: 8.5px; font-weight: 600; border-radius: 999px; padding: 1px 7px; margin-${rtl ? "left" : "right"}: 4px; }
  .pill.blue { background: #EEF3FE; color: ${C.electric}; }
  .pill.grey { background: ${C.canvas}; color: ${C.muted}; }
  .pill.outline { border: 1px solid ${C.line}; color: ${C.muted}; }
  .pill.warn { background: #FDECEA; color: ${C.danger}; }

  .header { display: flex; align-items: center; justify-content: space-between; padding-bottom: 12px; border-bottom: 3px solid ${C.electric}; }
  .brand { display: flex; align-items: center; gap: 8px; direction: ltr; }
  .doc-title { text-align: ${rtl ? "left" : "right"}; }
  .doc-title .t { font-size: 16px; font-weight: 700; }
  .meta { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-top: 12px; }
  .meta div { background: ${C.canvas}; border-radius: 8px; padding: 6px 8px; }
  .meta .k { font-size: 8.5px; color: ${C.muted}; }
  .meta .v { font-weight: 600; }

  .status { margin-top: 12px; border-radius: 10px; padding: 8px 12px; font-weight: 600; }
  .status.ok { background: #E8F6EE; border: 1px solid ${C.success}; color: ${C.success}; }
  .status.partial { background: #FDECEA; border: 1px solid ${C.danger}; color: ${C.danger}; }
  .note { margin-top: 6px; font-size: 9px; color: ${C.muted}; }

  .summary { font-size: 12px; line-height: 1.6; }
  .facts { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 10px; }
  .facts .card .v { font-weight: 700; font-size: 11.5px; }
  .facts .card .k { font-size: 8.5px; color: ${C.muted}; }

  .moment { display: flex; gap: 10px; padding-bottom: 12px; }
  .rail { width: 12px; display: flex; flex-direction: column; align-items: center; }
  .dot { width: 9px; height: 9px; border-radius: 50%; background: ${C.electric}; margin-top: 3px; box-shadow: 0 0 0 3px #EEF3FE; }
  .line { flex: 1; width: 2px; background: ${C.line}; margin-top: 3px; }
  .moment .body { flex: 1; }
  .moment img { width: 132px; height: 90px; object-fit: cover; border-radius: 8px; border: 1px solid ${C.line}; }
  .time { font-weight: 700; margin-${rtl ? "left" : "right"}: 6px; }

  .item { padding: 7px 0; border-top: 1px solid ${C.line}; }
  .item:first-of-type { border-top: 0; }
  .quote { border-${start}: 2px solid ${C.electric}; padding-${start}: 8px; margin-top: 4px; }
  .visible { background: ${C.canvas}; border-radius: 6px; padding: 4px 8px; margin-top: 4px; }
  .grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  ul { margin: 4px 0 0; padding-${start}: 16px; }
  li { margin: 2px 0; }

  table { width: 100%; border-collapse: collapse; }
  th { text-align: ${start}; font-size: 8.5px; color: ${C.muted}; font-weight: 600; padding: 5px 6px; border-bottom: 1px solid ${C.line}; }
  td { padding: 5px 6px; border-bottom: 1px solid ${C.line}; vertical-align: top; }
  .mono { font-family: Menlo, "Roboto Mono", monospace; font-size: 7.5px; word-break: break-all; direction: ltr; text-align: left; }
  .photos { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; margin-bottom: 8px; }
  .photos img { width: 100%; height: 110px; object-fit: cover; border-radius: 8px; }
  .footer { margin-top: 22px; padding-top: 10px; border-top: 1px solid ${C.line}; font-size: 8.5px; color: ${C.muted}; display: flex; justify-content: space-between; gap: 12px; }
  `;
}

export function renderReportHtml(input: PdfInput): string {
  const { report, t, language, images } = input;
  const { locale, rtl } = LANGUAGES[language];
  const evidence = new Map(report.evidence.map((e) => [e.evidenceId, e]));
  const files = new Map(input.files.map((f) => [f.id, f]));
  const observations = new Map(report.observations.map((o) => [o.id, o]));
  const name = (e: EvidenceEntry | undefined) => (e ? evidenceName(t, e) : "");
  const size = (bytes: number) =>
    new Intl.NumberFormat(locale, {
      style: "unit",
      unit: "megabyte",
      maximumFractionDigits: 1,
    }).format(bytes / 1_000_000);

  const categoryLabel =
    report.category.value === "unknown"
      ? t("report.category.unknown")
      : t(INCIDENT_TYPE_LABEL_KEYS[report.category.value]);
  const region =
    report.region.country && report.region.status !== "unknown"
      ? `${flagOf(report.region.country)} ${countryName(report.region.country, language)}`
      : t("report.region.unknownShort");

  const momentTime = (o: Observation) => {
    const e = o.evidenceId ? evidence.get(o.evidenceId) : undefined;
    const at = momentClock(o, e);
    if (!at) return null;
    if (!at.approximate) return formatClock(at.iso, locale);
    return t("report.approximately", { time: formatClock(at.iso, locale) });
  };

  const basisPill = (o: Observation) =>
    `<span class="pill ${o.basis === "observed" ? "blue" : "outline"}">${esc(t(`report.basis.${o.basis}`))}</span>`;
  const sourcePill = (o: Observation) => {
    const e = o.evidenceId ? evidence.get(o.evidenceId) : undefined;
    if (!e) return "";
    const offset =
      o.startSec != null
        ? ` · ${t("report.approximately", { time: formatOffset(o.startSec) })}`
        : "";
    return `<span class="pill grey">${esc(name(e) + offset)}</span>`;
  };

  const observationHtml = (o: Observation) => `
    <div class="item avoid">
      <div>${basisPill(o)}${sourcePill(o)}</div>
      ${auto(o.description)}
      ${o.visibleText ? `<div class="visible"><span class="muted small">${esc(t("report.visibleText"))}</span>${auto(o.visibleText)}</div>` : ""}
      ${
        o.quote
          ? `<div class="quote"><span class="muted small">${esc(t("report.asSaid"))}</span>${auto(`“${o.quote.original}”`)}${
              o.quote.translation
                ? `<span class="muted small">${esc(t("report.translation"))}</span>${auto(o.quote.translation)}`
                : ""
            }</div>`
          : ""
      }
      ${o.uncertainty ? `<p class="muted small" dir="auto">${esc(t("report.uncertainty", { text: o.uncertainty }))}</p>` : ""}
    </div>`;

  // --- sections --------------------------------------------------------

  const header = `
    <div class="header">
      <div class="brand">${markSvg(C.electric, 34)}${wordmarkSvg(C.ink, 150)}</div>
      <div class="doc-title">
        <div class="t">${esc(t("pdf.title"))}</div>
        <div class="muted small">${esc(t("pdf.reference"))}: ${esc(input.incidentId.slice(0, 8).toUpperCase())} · ${esc(t("pdf.version", { n: report.version }))}</div>
      </div>
    </div>
    <div class="meta">
      <div><div class="k">${esc(t("pdf.occurred"))}</div><div class="v">${esc(formatDate(input.occurredAt, locale))}</div></div>
      <div><div class="k">${esc(t("pdf.place"))}</div><div class="v" dir="auto">${esc(input.city ?? t("pdf.notGiven"))}</div></div>
      <div><div class="k">${esc(t("report.region.label"))}</div><div class="v">${esc(region)}${report.region.status === "uncertain" ? ` <span class="pill warn">?</span>` : ""}</div></div>
      <div><div class="k">${esc(t("report.category.title"))}</div><div class="v">${esc(categoryLabel)}</div></div>
      <div><div class="k">${esc(t("pdf.analyzed"))}</div><div class="v">${esc(formatDate(report.generatedAt, locale))}</div></div>
      <div><div class="k">${esc(t("pdf.language"))}</div><div class="v">${esc(LANGUAGES[report.language].endonym)}</div></div>
    </div>
    <div class="status ${report.completeness === "complete" ? "ok" : "partial"}">
      ${report.completeness === "complete" ? `✓ ${esc(t("report.complete"))}` : `⚠ ${esc(t("report.status.partial"))}`}
    </div>`;

  const found = `
    <div class="section">
      <h2>${esc(t("report.summary"))}</h2>
      ${auto(report.summary, "p", "summary")}
      <p class="note">ⓘ ${esc(t("report.notLegal"))}</p>
      <div class="facts">
        <div class="card"><div class="v">${esc(categoryLabel)}</div><div class="k">${esc(t("report.category.title"))}</div></div>
        <div class="card"><div class="v">${esc(t(`report.quality.${report.evidenceQuality}`))}</div><div class="k">${esc(t("report.quality.label"))}</div></div>
        <div class="card"><div class="v">${esc(region)}</div><div class="k">${esc(report.region.status === "uncertain" ? t("report.region.notConfirmed") : t("report.region.label"))}</div></div>
      </div>
      ${
        report.category.reason
          ? `<div class="soft avoid" style="margin-top:8px"><h3>${esc(t("report.category.why"))} <span class="pill grey">${esc(t(`report.confidence.${report.category.confidence}`))}</span></h3>${auto(report.category.reason)}</div>`
          : ""
      }
      ${
        report.category.userHint &&
        report.category.userHint !== report.category.value
          ? `<p class="note">${esc(t("report.category.yourChoice", { type: t(INCIDENT_TYPE_LABEL_KEYS[report.category.userHint]) }))}</p>`
          : ""
      }
    </div>`;

  const keyMoments = report.observations
    .filter((o) => o.keyMoment)
    .sort((a, b) => (a.startSec ?? 0) - (b.startSec ?? 0));
  const moments = keyMoments.length
    ? `<div class="section">
      <h2>${esc(t("report.keyMoments"))}</h2>
      ${keyMoments
        .map((o, i) => {
          const time = momentTime(o);
          const img = images[o.id];
          return `<div class="moment avoid">
            <div class="rail"><div class="dot"></div>${i < keyMoments.length - 1 ? `<div class="line"></div>` : ""}</div>
            <div class="body">
              <div>${time ? `<span class="time">${esc(time)}</span>` : ""}${basisPill(o)}${sourcePill(o)}</div>
              ${auto(o.description)}
              ${o.visibleText ? `<div class="visible"><span class="muted small">${esc(t("report.visibleText"))}</span>${auto(o.visibleText)}</div>` : ""}
            </div>
            ${img ? `<img src="${img}" alt="">` : ""}
          </div>`;
        })
        .join("")}
    </div>`
    : "";

  const otherObserved = report.observations.filter(
    (o) => o.basis === "observed" && !o.keyMoment,
  );
  const groups = [
    [
      t("report.findings.visual"),
      otherObserved.filter((o) => o.modality === "visual"),
    ],
    [
      t("report.findings.audio"),
      otherObserved.filter(
        (o) => o.modality === "audio" || o.modality === "transcript",
      ),
    ],
    [
      t("report.findings.other"),
      otherObserved.filter((o) => o.modality === "metadata"),
    ],
  ] as const;
  const observed = otherObserved.length
    ? `<div class="section">
      <h2>${esc(t("report.observedFacts"))}</h2>
      ${groups
        .filter(([, items]) => items.length)
        .map(
          ([label, items]) =>
            `<div class="card" style="margin-bottom:8px"><h3>${esc(label)}</h3>${items.map(observationHtml).join("")}</div>`,
        )
        .join("")}
    </div>`
    : "";

  const inferred = report.observations.filter(
    (o) => o.basis === "interpretation",
  );
  const explanations =
    report.interpretations.length || inferred.length
      ? `<div class="section">
      <h2>${esc(t("report.interpretations.title"))}</h2>
      <p class="note" style="margin:-4px 0 8px">${esc(t("report.interpretations.note"))}</p>
      ${report.interpretations
        .map(
          (i) =>
            `<div class="card avoid" style="margin-bottom:6px"><span class="pill outline">${esc(t(`report.confidence.${i.confidence}`))}</span>${auto(i.statement)}</div>`,
        )
        .join("")}
      ${inferred
        .map(
          (o) =>
            `<div class="card avoid" style="margin-bottom:6px"><span class="pill outline">${esc(t("report.basis.interpretation"))}</span>${auto(o.description)}</div>`,
        )
        .join("")}
    </div>`
      : "";

  const user = report.userProvided;
  const limits = [...user.conflicts, ...report.limitations];
  const unclear =
    report.missingInformation.length || limits.length
      ? `<div class="section">
      <h2>${esc(t("report.unclear.title"))}</h2>
      <div class="grid2">
        ${report.missingInformation.length ? `<div class="card avoid"><h3>${esc(t("report.missing"))}</h3><ul>${report.missingInformation.map((m) => `<li dir="auto">${esc(m)}</li>`).join("")}</ul></div>` : ""}
        ${limits.length ? `<div class="card avoid"><h3>${esc(t("report.limitations"))}</h3><ul>${limits.map((m) => `<li dir="auto">${esc(m)}</li>`).join("")}</ul></div>` : ""}
      </div>
    </div>`
      : "";

  const account =
    user.description || user.accountSummary || user.answers.length
      ? `<div class="section avoid">
      <h2>${esc(t("report.account.title"))}</h2>
      ${user.description ? `<div class="item"><span class="muted small">${esc(t("report.account.description"))}</span>${auto(user.description)}</div>` : ""}
      ${user.accountSummary ? `<div class="item"><span class="muted small">${esc(t("report.account.summary"))}</span>${auto(user.accountSummary)}</div>` : ""}
      ${user.answers
        .map(
          (a) =>
            `<div class="item"><span class="muted small" dir="auto">${esc(a.question)}</span>${auto(a.answer)}</div>`,
        )
        .join("")}
    </div>`
      : "";

  const transcripts = report.transcripts
    .map((tr) => {
      const e = evidence.get(tr.evidenceId);
      return `<div class="section">
        <h2>${esc(`${t("report.transcripts.title")} · ${name(e)}`)}</h2>
        ${tr.timing ? `<p class="note" style="margin:-4px 0 6px">${esc(tr.timing === "word" ? t("report.transcripts.word") : t("report.transcripts.approximate"))}</p>` : ""}
        <table>
          <tr><th style="width:62px">${esc(t("pdf.time"))}</th><th style="width:52px">${esc(t("pdf.speaker"))}</th><th>${esc(t("pdf.speech"))}</th></tr>
          ${tr.segments
            .map((s) => {
              const speaker = speakerIndex(s.speaker);
              const at =
                s.startSec == null
                  ? ""
                  : tr.timing === "word"
                    ? formatOffset(s.startSec)
                    : t("report.approximately", {
                        time: formatOffset(s.startSec),
                      });
              return `<tr class="avoid"><td>${esc(at)}</td><td>${speaker != null ? esc(t("report.transcripts.speaker", { index: speaker })) : ""}</td><td>${auto(s.text)}${s.translation ? `<p class="muted" dir="auto">${esc(t("report.translation"))}: ${esc(s.translation)}</p>` : ""}${s.unclear ? `<span class="pill warn">${esc(t("report.transcripts.unclear"))}</span>` : ""}</td></tr>`;
            })
            .join("")}
        </table>
      </div>`;
    })
    .join("");

  const timeline = report.timeline.length
    ? `<div class="section">
      <h2>${esc(t("report.timeline.title"))}</h2>
      <p class="note" style="margin:-4px 0 6px">${esc(t("report.timeline.note"))}</p>
      <table>
        ${report.timeline
          .map((entry) => {
            if (entry.kind === "capture") {
              const e = evidence.get(entry.evidenceId);
              if (!e) return "";
              const what = e.origin === "library" ? "imported" : "captured";
              return `<tr class="avoid"><td style="width:90px"><strong>${esc(formatClock(entry.at, locale))}</strong></td><td>${esc(t(`report.timeline.${what}.${e.kind}`, { index: e.index }))}</td></tr>`;
            }
            const o = observations.get(entry.observationId);
            if (!o) return "";
            const e = o.evidenceId ? evidence.get(o.evidenceId) : undefined;
            const at = entry.at
              ? e?.kind === "photo"
                ? formatClock(entry.at, locale)
                : t("report.approximately", {
                    time: formatClock(entry.at, locale),
                  })
              : "";
            return `<tr class="avoid"><td style="width:90px"><strong>${esc(at)}</strong></td><td>${basisPill(o)}${auto(o.description)}</td></tr>`;
          })
          .join("")}
      </table>
    </div>`
    : "";

  const photos = report.evidence
    .filter((e) => e.kind === "photo" && images[`photo:${e.evidenceId}`])
    .map((e) => `<img src="${images[`photo:${e.evidenceId}`]}" alt="">`)
    .join("");
  const integrity = `<div class="section">
      <h2>${esc(t("pdf.integrity.title"))}</h2>
      <p class="note" style="margin:-4px 0 8px">${esc(t("pdf.integrity.note"))}</p>
      ${photos ? `<div class="photos">${photos}</div>` : ""}
      <table>
        <tr>
          <th>${esc(t("pdf.integrity.item"))}</th><th>${esc(t("pdf.integrity.captured"))}</th>
          <th>${esc(t("pdf.integrity.duration"))}</th><th>${esc(t("pdf.integrity.size"))}</th>
          <th>${esc(t("pdf.integrity.status"))}</th><th style="width:36%">${esc(t("pdf.integrity.fingerprint"))}</th>
        </tr>
        ${report.evidence
          .map((e) => {
            const f = files.get(e.evidenceId);
            return `<tr class="avoid">
              <td><strong>${esc(name(e))}</strong></td>
              <td>${esc(isDated(e.origin) ? formatDate(e.capturedAt, locale) : t("report.evidence.undated"))}</td>
              <td>${e.durationMs != null ? esc(formatDuration(e.durationMs)) : "—"}</td>
              <td>${f ? esc(size(f.sizeBytes)) : "—"}</td>
              <td>${e.issue ? `<span class="pill warn">${esc(t(`report.evidence.issue.${e.issue}`))}</span>` : `<span class="pill blue">${esc(t("report.evidence.analyzed"))}</span>`}</td>
              <td class="mono">${f ? esc(f.sha256) : "—"}</td>
            </tr>`;
          })
          .join("")}
      </table>
    </div>`;

  const footer = `<div class="footer">
      <span>${esc(t("report.disclaimer"))}</span>
      <span style="white-space:nowrap">${esc(t("pdf.exported", { date: formatDate(input.exportedAt.toISOString(), locale) }))}</span>
    </div>`;

  return `<!DOCTYPE html>
<html lang="${language === "ary" ? "ar" : language}" dir="${rtl ? "rtl" : "ltr"}">
<head><meta charset="utf-8"><meta name="viewport" content="width=595"><style>${styles(rtl)}</style></head>
<body>
${header}${found}${moments}${observed}${explanations}${unclear}${account}${transcripts}${timeline}${integrity}${footer}
</body>
</html>`;
}
