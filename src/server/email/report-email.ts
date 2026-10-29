import { LANGUAGES, type AppLanguage } from "@/i18n/languages";
import type { IncidentType } from "@/lib/incidents/model";
import type { ReportContent } from "@/lib/reports/model";

// The email that carries a report (Resend). Built on the server from the
// stored report, never from text sent by the app, so the feature can't be
// used to send arbitrary content. Written in the report's language, in the
// app's identity (Electric Blue, Chameleon AI lockup from ImageKit), with
// tables and inline styles because that's what email clients render. The
// full report is the attached PDF; the email is its cover page.

const C = {
  canvas: "#EDF1F5",
  sheet: "#FFFFFF",
  electric: "#0246F1",
  ink: "#0B1A3A",
  muted: "#4A5878",
  line: "#DCE4EE",
  select: "#EEF3FE",
  success: "#16A34A",
};

type Strings = {
  subject: (category: string, date: string) => string;
  title: string;
  introSelf: string;
  introOther: (sender: string) => string;
  found: string;
  category: string;
  quality: string;
  region: string;
  unknownRegion: string;
  moments: string;
  attachment: string;
  disclaimer: string;
  footerSelf: string;
  footerOther: (sender: string) => string;
  types: Record<IncidentType | "unknown", string>;
  qualities: Record<ReportContent["evidenceQuality"], string>;
};

const STRINGS: Record<AppLanguage, Strings> = {
  en: {
    subject: (c, d) => `Incident report: ${c} · ${d}`,
    title: "AI incident report",
    introSelf: "Here is your incident report, as you asked.",
    introOther: (s) =>
      `${s} shared an incident report with you using Chameleon AI.`,
    found: "What we found",
    category: "Incident category",
    quality: "Evidence quality",
    region: "Region",
    unknownRegion: "Unknown",
    moments: "Key moments",
    attachment:
      "The full report, with every finding, transcript and evidence fingerprint, is attached as a PDF.",
    disclaimer:
      "This report describes what the evidence shows. It doesn’t decide who is at fault and isn’t legal advice.",
    footerSelf:
      "You received this email because you sent this report to yourself from the Chameleon AI app.",
    footerOther: (s) =>
      `You received this email because ${s} sent it to you from the Chameleon AI app. Reply to reach them.`,
    types: {
      accident: "Accident",
      theft: "Theft",
      scam: "Scam / Fraud",
      harassment: "Harassment",
      dispute: "Dispute",
      property_damage: "Property damage",
      other: "Other",
      unknown: "Not clear",
    },
    qualities: {
      good: "Good",
      limited: "Limited",
      poor: "Poor",
      insufficient: "Not enough to tell",
    },
  },
  fr: {
    subject: (c, d) => `Rapport d’incident : ${c} · ${d}`,
    title: "Rapport d’incident IA",
    introSelf: "Voici votre rapport d’incident, comme demandé.",
    introOther: (s) =>
      `${s} vous a partagé un rapport d’incident avec Chameleon AI.`,
    found: "Ce que nous avons constaté",
    category: "Catégorie de l’incident",
    quality: "Qualité des preuves",
    region: "Région",
    unknownRegion: "Inconnue",
    moments: "Moments clés",
    attachment:
      "Le rapport complet, avec chaque constat, les transcriptions et les empreintes des preuves, est joint en PDF.",
    disclaimer:
      "Ce rapport décrit ce que montrent les preuves. Il ne désigne pas de responsable et ne constitue pas un conseil juridique.",
    footerSelf:
      "Vous recevez cet e-mail car vous vous êtes envoyé ce rapport depuis l’application Chameleon AI.",
    footerOther: (s) =>
      `Vous recevez cet e-mail car ${s} vous l’a envoyé depuis l’application Chameleon AI. Répondez pour lui écrire.`,
    types: {
      accident: "Accident",
      theft: "Vol",
      scam: "Arnaque / Fraude",
      harassment: "Harcèlement",
      dispute: "Litige",
      property_damage: "Dégâts matériels",
      other: "Autre",
      unknown: "Pas clair",
    },
    qualities: {
      good: "Bonne",
      limited: "Limitée",
      poor: "Faible",
      insufficient: "Insuffisante",
    },
  },
  ar: {
    subject: (c, d) => `تقرير حادث: ${c} · ${d}`,
    title: "تقرير الحادث بالذكاء الاصطناعي",
    introSelf: "إليك تقرير الحادث كما طلبت.",
    introOther: (s) => `شارك ${s} معك تقرير حادث عبر Chameleon AI.`,
    found: "ما توصّلنا إليه",
    category: "فئة الحادث",
    quality: "جودة الأدلة",
    region: "المنطقة",
    unknownRegion: "غير معروفة",
    moments: "اللحظات الرئيسية",
    attachment:
      "التقرير الكامل، بكل الملاحظات والنصوص المفرَّغة وبصمات الأدلة، مرفق بصيغة PDF.",
    disclaimer:
      "يصف هذا التقرير ما تُظهره الأدلة. لا يحدّد المسؤول عن الخطأ وليس استشارة قانونية.",
    footerSelf:
      "وصلك هذا البريد لأنك أرسلت هذا التقرير إلى نفسك من تطبيق Chameleon AI.",
    footerOther: (s) =>
      `وصلك هذا البريد لأن ${s} أرسله إليك من تطبيق Chameleon AI. ردّ على الرسالة للتواصل معه.`,
    types: {
      accident: "حادث سير",
      theft: "سرقة",
      scam: "احتيال",
      harassment: "تحرّش",
      dispute: "نزاع",
      property_damage: "أضرار مادية",
      other: "أخرى",
      unknown: "غير واضحة",
    },
    qualities: {
      good: "جيدة",
      limited: "محدودة",
      poor: "ضعيفة",
      insufficient: "غير كافية",
    },
  },
  ary: {
    subject: (c, d) => `تقرير الحادثة: ${c} · ${d}`,
    title: "تقرير الحادثة بالذكاء الاصطناعي",
    introSelf: "هاهو التقرير ديال الحادثة، كيفما طلبتي.",
    introOther: (s) => `${s} بارطاجا معاك تقرير ديال حادثة بـ Chameleon AI.`,
    found: "شنو لقينا",
    category: "نوع الحادثة",
    quality: "جودة الأدلة",
    region: "المنطقة",
    unknownRegion: "ما معروفاش",
    moments: "اللحظات المهمة",
    attachment:
      "التقرير كامل، بكل الملاحظات والكلام المكتوب والبصمات ديال الأدلة، مرفوق PDF.",
    disclaimer:
      "هاد التقرير كيوصف اللي كتبيّنو الأدلة. ما كيحكمش شكون الغالط وماشي استشارة قانونية.",
    footerSelf:
      "وصلك هاد الإيميل حيت صيفطتي هاد التقرير لراسك من تطبيق Chameleon AI.",
    footerOther: (s) =>
      `وصلك هاد الإيميل حيت ${s} صيفطو ليك من تطبيق Chameleon AI. جاوب باش تتواصل معاه.`,
    types: {
      accident: "حادثة سير",
      theft: "سرقة",
      scam: "نصب / تحايل",
      harassment: "تحرّش",
      dispute: "مشكل / نزاع",
      property_damage: "خسارة فالحوايج",
      other: "حاجة خرا",
      unknown: "ما واضحش",
    },
    qualities: {
      good: "مزيانة",
      limited: "محدودة",
      poor: "ضعيفة",
      insufficient: "ما كافياش",
    },
  },
};

const esc = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export type ReportEmailInput = {
  report: ReportContent;
  /** null: sent to the person's own address. */
  senderEmail: string | null;
  /** Public ImageKit endpoint, for the hosted logo. */
  assetsEndpoint: string;
};

export function reportEmail({
  report,
  senderEmail,
  assetsEndpoint,
}: ReportEmailInput) {
  const language = report.language;
  const s = STRINGS[language];
  const { locale, rtl } = LANGUAGES[language];
  const dir = rtl ? "rtl" : "ltr";
  const align = rtl ? "right" : "left";
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(
    new Date(report.generatedAt),
  );
  const time = (iso: string) =>
    new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  const category = s.types[report.category.value];
  const region =
    report.region.country && report.region.status !== "unknown"
      ? (new Intl.DisplayNames([locale], { type: "region" }).of(
          report.region.country,
        ) ?? report.region.country)
      : s.unknownRegion;
  const logo = `${assetsEndpoint.replace(/\/+$/, "")}/app-assets/brand/chameleon-horizontal-white.svg?tr=f-png,w-360`;

  const byId = new Map(report.evidence.map((e) => [e.evidenceId, e]));
  const moments = report.observations
    .filter((o) => o.keyMoment)
    .slice(0, 3)
    .map((o) => {
      const e = o.evidenceId ? byId.get(o.evidenceId) : undefined;
      const at =
        e && o.startSec != null
          ? `≈ ${time(new Date(Date.parse(e.capturedAt) + o.startSec * 1000).toISOString())}`
          : e
            ? time(e.capturedAt)
            : "";
      return { at, text: o.description };
    });

  const intro = senderEmail ? s.introOther(senderEmail) : s.introSelf;
  const footer = senderEmail ? s.footerOther(senderEmail) : s.footerSelf;
  const fact = (label: string, value: string) => `
    <td style="padding:12px;border:1px solid ${C.line};border-radius:12px;background:${C.sheet};width:33%;vertical-align:top" dir="${dir}">
      <div style="font-size:14px;font-weight:700;color:${C.ink};text-align:${align}">${esc(value)}</div>
      <div style="font-size:12px;color:${C.muted};margin-top:2px;text-align:${align}">${esc(label)}</div>
    </td>`;

  const html = `<!DOCTYPE html>
<html lang="${language === "ary" ? "ar" : language}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(s.title)}</title></head>
<body style="margin:0;padding:0;background:${C.canvas};font-family:-apple-system,'Segoe UI',Roboto,'Noto Sans Arabic',Arial,sans-serif;color:${C.ink}">
  <div style="display:none;max-height:0;overflow:hidden">${esc(report.summary.slice(0, 140))}</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${C.canvas};padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:${C.sheet};border-radius:20px;overflow:hidden" dir="${dir}">
        <tr><td style="background:${C.electric};padding:22px 24px;text-align:${align}">
          <img src="${logo}" width="180" alt="Chameleon AI" style="display:block;border:0;height:auto;${rtl ? "margin-left:auto" : ""}">
        </td></tr>
        <tr><td style="padding:24px 24px 8px;text-align:${align}">
          <div style="font-size:13px;color:${C.muted}">${esc(date)}</div>
          <h1 style="margin:6px 0 10px;font-size:22px;line-height:28px;color:${C.ink}">${esc(s.title)}</h1>
          <p style="margin:0 0 16px;font-size:15px;line-height:22px;color:${C.muted}">${esc(intro)}</p>
          <div style="background:${C.select};border-radius:14px;padding:14px 16px">
            <div style="font-size:15px;font-weight:700;color:${C.ink};margin-bottom:6px">${esc(s.found)}</div>
            <div style="font-size:15px;line-height:22px;color:${C.ink}">${esc(report.summary)}</div>
          </div>
        </td></tr>
        <tr><td style="padding:8px 24px">
          <table role="presentation" width="100%" cellspacing="6" cellpadding="0"><tr>
            ${fact(s.category, category)}${fact(s.quality, s.qualities[report.evidenceQuality])}${fact(s.region, region)}
          </tr></table>
        </td></tr>
        ${
          moments.length > 0
            ? `<tr><td style="padding:8px 24px;text-align:${align}">
          <div style="font-size:15px;font-weight:700;color:${C.ink};margin:8px 0">${esc(s.moments)}</div>
          ${moments
            .map(
              (
                m,
              ) => `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin-bottom:10px"><tr>
            <td style="width:10px;vertical-align:top;padding-top:6px"><div style="width:8px;height:8px;border-radius:4px;background:${C.electric}"></div></td>
            <td style="padding-${rtl ? "right" : "left"}:10px;text-align:${align}">
              ${m.at ? `<div style="font-size:13px;font-weight:700;color:${C.ink}">${esc(m.at)}</div>` : ""}
              <div style="font-size:14px;line-height:20px;color:${C.ink}">${esc(m.text)}</div>
            </td></tr></table>`,
            )
            .join("")}
        </td></tr>`
            : ""
        }
        <tr><td style="padding:8px 24px 20px;text-align:${align}">
          <div style="border:1px solid ${C.line};border-radius:14px;padding:12px 14px;font-size:14px;line-height:20px;color:${C.ink}">📎 ${esc(s.attachment)}</div>
          <p style="margin:14px 0 0;font-size:12px;line-height:18px;color:${C.muted}">${esc(s.disclaimer)}</p>
        </td></tr>
        <tr><td style="background:${C.canvas};padding:16px 24px;text-align:${align};font-size:12px;line-height:18px;color:${C.muted}">
          <strong style="color:${C.ink}">Chameleon AI</strong> · Incident Guide<br>${esc(footer)}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const text = [
    s.title,
    date,
    "",
    intro,
    "",
    `${s.found}:`,
    report.summary,
    "",
    `${s.category}: ${category}`,
    `${s.quality}: ${s.qualities[report.evidenceQuality]}`,
    `${s.region}: ${region}`,
    ...(moments.length
      ? [
          "",
          `${s.moments}:`,
          ...moments.map((m) => `- ${m.at ? `${m.at} ` : ""}${m.text}`),
        ]
      : []),
    "",
    s.attachment,
    s.disclaimer,
    "",
    footer,
  ].join("\n");

  return { subject: s.subject(category, date), html, text };
}
