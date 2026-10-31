import { LANGUAGES, type AppLanguage } from "@/i18n/languages";

// "Your report is ready" by email (Resend), for when no notification could
// reach the person's devices (src/server/push/ready-email-service.ts). Same
// rule as notifications: an inbox is not the app, so the email says that a
// report is ready or couldn't be finished, and nothing about the incident
// (no summary, place, type, names or date of the incident). The app opens
// it, behind its evidence lock.

export const READY_EMAIL_KINDS = ["report_ready", "report_failed"] as const;
export type ReadyEmailKind = (typeof READY_EMAIL_KINDS)[number];

const C = {
  canvas: "#EDF1F5",
  sheet: "#FFFFFF",
  electric: "#0246F1",
  ink: "#0B1A3A",
  muted: "#4A5878",
};

type Strings = Record<
  ReadyEmailKind,
  { subject: string; title: string; body: string; button: string }
> & {
  how: string;
  footer: string;
};

const STRINGS: Record<AppLanguage, Strings> = {
  en: {
    report_ready: {
      subject: "Your AI report is ready",
      title: "Your AI report is ready",
      body: "The analysis of the incident you recorded is finished.",
      button: "Open my report",
    },
    report_failed: {
      subject: "Your AI report couldn’t be finished",
      title: "Your AI report couldn’t be finished",
      body: "Something went wrong while analysing the incident you recorded. Your evidence is safe on your device, and you can send it again.",
      button: "Open and try again",
    },
    how: "Open Chameleon AI on your device to see it.",
    footer:
      "You received this email because notifications couldn’t reach your device. You can turn these emails off in the app: Settings → Notifications.",
  },
  fr: {
    report_ready: {
      subject: "Votre rapport IA est prêt",
      title: "Votre rapport IA est prêt",
      body: "L’analyse de l’incident que vous avez enregistré est terminée.",
      button: "Ouvrir mon rapport",
    },
    report_failed: {
      subject: "Votre rapport IA n’a pas pu être terminé",
      title: "Votre rapport IA n’a pas pu être terminé",
      body: "Un problème est survenu pendant l’analyse de l’incident que vous avez enregistré. Vos preuves sont en sécurité sur votre appareil, et vous pouvez les renvoyer.",
      button: "Ouvrir et réessayer",
    },
    how: "Ouvrez Chameleon AI sur votre appareil pour le voir.",
    footer:
      "Vous recevez cet e-mail car les notifications n’ont pas pu atteindre votre appareil. Vous pouvez désactiver ces e-mails dans l’application : Réglages → Notifications.",
  },
  ar: {
    report_ready: {
      subject: "تقريرك بالذكاء الاصطناعي جاهز",
      title: "تقريرك بالذكاء الاصطناعي جاهز",
      body: "اكتمل تحليل الحادث الذي سجّلته.",
      button: "افتح تقريري",
    },
    report_failed: {
      subject: "تعذّر إكمال تقريرك بالذكاء الاصطناعي",
      title: "تعذّر إكمال تقريرك بالذكاء الاصطناعي",
      body: "حدث خطأ أثناء تحليل الحادث الذي سجّلته. أدلتك محفوظة بأمان على جهازك، ويمكنك إرسالها مرة أخرى.",
      button: "افتح وأعد المحاولة",
    },
    how: "افتح Chameleon AI على جهازك للاطلاع عليه.",
    footer:
      "وصلك هذا البريد لأن الإشعارات لم تصل إلى جهازك. يمكنك إيقاف هذه الرسائل من التطبيق: الإعدادات ← الإشعارات.",
  },
  ary: {
    report_ready: {
      subject: "التقرير ديالك بالذكاء الاصطناعي واجد",
      title: "التقرير ديالك بالذكاء الاصطناعي واجد",
      body: "التحليل ديال الحادث اللي سجّلتي سالا.",
      button: "حلّ التقرير ديالي",
    },
    report_failed: {
      subject: "ما قدّيناش نكمّلو التقرير ديالك",
      title: "ما قدّيناش نكمّلو التقرير ديالك",
      body: "وقع مشكل فاش كنا كنحلّلو الحادث اللي سجّلتي. الأدلة ديالك محفوظة مزيان فالجهاز ديالك، وتقدر تعاود تصيفطها.",
      button: "حلّ وعاود جرّب",
    },
    how: "حلّ Chameleon AI فالجهاز ديالك باش تشوفو.",
    footer:
      "وصلاتك هاد الرسالة حيت الإشعارات ما وصلاتش للجهاز ديالك. تقدر توقّف هاد الرسائل من التطبيق: الإعدادات ← الإشعارات.",
  },
};

const esc = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export function readyEmail({
  kind,
  language,
  assetsEndpoint,
  link,
}: {
  kind: ReadyEmailKind;
  language: AppLanguage;
  /** Public ImageKit endpoint, for the hosted logo. */
  assetsEndpoint: string;
  /** Opens the app on the right screen (src/server/app-links.ts); null: no button. */
  link: string | null;
}) {
  const s = STRINGS[language] ?? STRINGS.en;
  const m = s[kind];
  const { rtl } = LANGUAGES[language] ?? LANGUAGES.en;
  const dir = rtl ? "rtl" : "ltr";
  const align = rtl ? "right" : "left";
  const logo = `${assetsEndpoint.replace(/\/+$/, "")}/app-assets/brand/chameleon-horizontal-white.svg?tr=f-png,w-360`;

  const html = `<!DOCTYPE html>
<html lang="${language === "ary" ? "ar" : language}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(m.title)}</title></head>
<body style="margin:0;padding:0;background:${C.canvas};font-family:-apple-system,'Segoe UI',Roboto,'Noto Sans Arabic',Arial,sans-serif;color:${C.ink}">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${C.canvas};padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:${C.sheet};border-radius:20px;overflow:hidden" dir="${dir}">
        <tr><td style="background:${C.electric};padding:22px 24px;text-align:${align}">
          <img src="${logo}" width="180" alt="Chameleon AI" style="display:block;border:0;height:auto;${rtl ? "margin-left:auto" : ""}">
        </td></tr>
        <tr><td style="padding:24px;text-align:${align}">
          <h1 style="margin:0 0 10px;font-size:22px;line-height:28px;color:${C.ink}">${esc(m.title)}</h1>
          <p style="margin:0 0 10px;font-size:15px;line-height:22px;color:${C.ink}">${esc(m.body)}</p>
          ${
            link
              ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:18px 0 6px"><tr><td style="background:${C.electric};border-radius:999px">
            <a href="${esc(link)}" style="display:inline-block;padding:14px 28px;font-size:16px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:999px">${esc(m.button)}</a>
          </td></tr></table>`
              : `<p style="margin:0;font-size:15px;line-height:22px;color:${C.muted}">${esc(s.how)}</p>`
          }
        </td></tr>
        <tr><td style="background:${C.canvas};padding:16px 24px;text-align:${align};font-size:12px;line-height:18px;color:${C.muted}">
          <strong style="color:${C.ink}">Chameleon AI</strong> · Incident Guide<br>${esc(s.footer)}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const text = [m.title, "", m.body, link ? `${m.button}: ${link}` : s.how, "", s.footer].join("\n");
  return { subject: m.subject, html, text };
}
