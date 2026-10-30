import { File, Paths } from "expo-file-system";
import type { TFunction } from "i18next";

import { LANGUAGES, type AppLanguage } from "@/i18n/languages";
import type { DocumentContent } from "@/lib/guidance/model";
import type { ReportContent } from "@/lib/reports/model";
import { evidenceName, formatClock, formatDate } from "@/lib/reports/presentation";
import { light as C } from "@/theme/brand-palette";

// A prepared document (Step 7) as a PDF, made on this device with
// expo-print and handed to the system share sheet only when the person
// taps Export: the app never sends it anywhere by itself. The header says
// what it is: a draft prepared with Chameleon AI, to review before use,
// never an official form.

const esc = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const auto = (value: string, tag = "p", cls = "") =>
  `<${tag} dir="auto"${cls ? ` class="${cls}"` : ""}>${esc(value)}</${tag}>`;

export function renderDocumentHtml(input: {
  content: DocumentContent;
  report: ReportContent | null;
  t: TFunction;
  language: AppLanguage;
  incidentId: string;
  exportedAt: Date;
}) {
  const { content, t, language } = input;
  const { rtl, locale } = LANGUAGES[language];
  const start = rtl ? "right" : "left";
  const evidence = new Map(input.report?.evidence.map((e) => [e.evidenceId, e]) ?? []);
  const title = content.title || t(`guidance.documents.names.${content.kind}`);

  const sections = content.sections
    .map(
      (s) => `<section>${auto(s.heading, "h2")}${s.blocks
        .map((b) => {
          const time = b.at
            ? b.approximate
              ? t("guidance.documents.approximate", { time: formatClock(b.at, locale) })
              : formatClock(b.at, locale)
            : null;
          return `<div class="block">${time ? `<span class="time">${esc(time)}</span>` : ""}${auto(b.text)}<span class="basis">${esc(
            t(`guidance.documents.basis.${b.basis}`),
          )}${b.edited ? ` · ${esc(t("guidance.documents.edited"))}` : ""}</span></div>`;
        })
        .join("")}</section>`,
    )
    .join("");

  const fields = content.missingFields.filter((f) => f.answer);
  const fieldsHtml = fields.length
    ? `<section><h2>${esc(t("guidance.documents.pdfFields"))}</h2>${fields
        .map((f) => `<div class="row">${auto(f.label, "p", "muted")}${auto(f.answer!)}</div>`)
        .join("")}</section>`
    : "";

  const groups = ["attached", "required_verified", "to_confirm", "useful", "missing"] as const;
  const itemsHtml = groups
    .map((g) => {
      const items = content.items.filter((i) => i.group === g);
      if (!items.length) return "";
      return `<section><h2>${esc(t(`guidance.documents.groups.${g}`))}</h2>${items
        .map((i) => {
          const entry = i.evidenceId ? evidence.get(i.evidenceId) : undefined;
          const label = entry ? evidenceName(t, entry) : i.label;
          return `<div class="item"><span class="box">${i.checked ? "☑" : "☐"}</span>${auto(label)}</div>`;
        })
        .join("")}</section>`;
    })
    .join("");

  const sourcesHtml = content.sources.length
    ? `<section><h2>${esc(t("guidance.documents.pdfSources"))}</h2>${content.sources
        .map((s) => `<p dir="ltr" class="muted small">${esc(s.url)}</p>`)
        .join("")}</section>`
    : "";

  return `<!doctype html><html lang="${language === "ary" ? "ar" : language}" dir="${rtl ? "rtl" : "ltr"}"><head><meta charset="utf-8"><style>
  @page { size: A4; margin: 34px 30px 40px; }
  body { font-family: -apple-system, "Helvetica Neue", Roboto, "Noto Sans", "Geeza Pro", "Noto Naskh Arabic", sans-serif; color: ${C.ink}; font-size: 11px; line-height: 1.55; margin: 0; }
  h1 { font-size: 18px; margin: 0 0 4px; }
  h2 { font-size: 12.5px; margin: 16px 0 6px; padding-top: 10px; border-top: 1px solid ${C.line}; }
  p { margin: 0; }
  .muted { color: ${C.muted}; }
  .small { font-size: 9px; }
  .banner { margin: 10px 0 4px; padding: 8px 10px; border: 1px solid ${C.line}; border-radius: 8px; color: ${C.muted}; }
  .block { margin: 6px 0 10px; }
  .time { display: block; font-weight: 600; color: ${C.electric}; font-size: 10px; text-align: ${start}; }
  .basis { display: block; color: ${C.muted}; font-size: 8.5px; margin-top: 2px; text-align: ${start}; }
  .row { margin: 4px 0; }
  .item { display: flex; gap: 6px; margin: 3px 0; }
  .box { width: 14px; }
</style></head><body>
  ${auto(title, "h1")}
  <p class="muted small">${esc(t("guidance.documents.pdfReference"))}: ${esc(input.incidentId.slice(0, 8).toUpperCase())} · ${esc(t("guidance.documents.pdfPrepared"))}: ${esc(formatDate(input.exportedAt.toISOString(), locale))}</p>
  <div class="banner">${esc(t("guidance.documents.pdfTitle"))}. ${esc(
    content.kind === "complaint" ? t("guidance.documents.notOfficial") : t("guidance.documents.fromReport"),
  )}</div>
  ${sections}${fieldsHtml}${itemsHtml}${sourcesHtml}
</body></html>`;
}

/** Renders and opens the share sheet. Throws if the build lacks expo-print. */
export async function exportDocumentPdf(input: Parameters<typeof renderDocumentHtml>[0]) {
  const [print, sharing] = await Promise.all([import("expo-print"), import("expo-sharing")]);
  const html = renderDocumentHtml(input);
  const printed = await print.printToFileAsync({ html, width: 595, height: 842 });
  const fileName = `Chameleon-AI-${input.content.kind}-${input.exportedAt
    .toISOString()
    .slice(0, 10)}-${input.incidentId.slice(0, 8).toUpperCase()}.pdf`;
  const target = new File(Paths.cache, fileName);
  if (target.exists) target.delete();
  new File(printed.uri).move(target);
  await sharing.shareAsync(target.uri, {
    mimeType: "application/pdf",
    UTI: "com.adobe.pdf",
    dialogTitle: input.content.title || fileName,
  });
}
