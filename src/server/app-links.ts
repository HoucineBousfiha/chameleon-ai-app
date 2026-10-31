import { LANGUAGES, isAppLanguage, type AppLanguage } from "@/i18n/languages";
import { isAllowedPushUrl } from "@/lib/push/model";

// Buttons in emails that open a screen of the app ("Open my report").
// Email apps block custom schemes (chameleonaiapp://), so the button is an
// https link to /open on our server, which opens the app on that screen.
// Only the screens notifications may open are allowed (same allowlist), and
// the link carries nothing but that path and the language.

export const APP_SCHEME = "chameleonaiapp";
const ANDROID_PACKAGE = "com.houcineexpo.chameleonaiapp";

/** Where /open is served: the public app URL, else the API's origin. */
function base(): string | null {
  const url = (process.env.APP_LINKS_URL ?? process.env.API_ORIGIN)?.trim();
  return url && /^https:\/\//.test(url) ? url.replace(/\/+$/, "") : null;
}

/** The https link for a button, or null when there's no public URL. */
export function openLink(path: string, language: AppLanguage): string | null {
  const root = base();
  if (!root || !isAllowedPushUrl(path)) return null;
  return `${root}/open?to=${encodeURIComponent(path)}&l=${language}`;
}

const STRINGS: Record<
  AppLanguage,
  { title: string; body: string; button: string }
> = {
  en: {
    title: "Opening Chameleon AI…",
    body: "If the app doesn’t open by itself, tap the button. Open this link on the device where you use Chameleon AI.",
    button: "Open in Chameleon AI",
  },
  fr: {
    title: "Ouverture de Chameleon AI…",
    body: "Si l’application ne s’ouvre pas toute seule, touchez le bouton. Ouvrez ce lien sur l’appareil où vous utilisez Chameleon AI.",
    button: "Ouvrir dans Chameleon AI",
  },
  ar: {
    title: "جارٍ فتح Chameleon AI…",
    body: "إذا لم يُفتح التطبيق تلقائيًا، اضغط على الزر. افتح هذا الرابط على الجهاز الذي تستخدم فيه Chameleon AI.",
    button: "فتح في Chameleon AI",
  },
  ary: {
    title: "كنحلّو Chameleon AI…",
    body: "إلا ما تحلّش التطبيق بوحدو، ضغط على البوطونة. حلّ هاد الرابط فالجهاز اللي كتخدم فيه Chameleon AI.",
    button: "حلّ فـ Chameleon AI",
  },
};

const esc = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

/**
 * GET /open?to=/incident/…/report&l=fr: a small page that opens the app on
 * that screen (Android: Chrome's intent link, which falls back to this
 * page), with a button in case the automatic opening is blocked.
 */
export function openPage(url: URL, userAgent: string): Response {
  const to = url.searchParams.get("to") ?? "";
  const lang = url.searchParams.get("l");
  const language: AppLanguage = isAppLanguage(lang) ? lang : "en";
  if (!isAllowedPushUrl(to)) {
    return new Response("Not found", {
      status: 404,
      headers: { "Content-Type": "text/plain" },
    });
  }
  const path = to.replace(/^\//, "");
  const android = /android/i.test(userAgent);
  const target = android
    ? `intent://${path}#Intent;scheme=${APP_SCHEME};package=${ANDROID_PACKAGE};end`
    : `${APP_SCHEME}://${path}`;
  const s = STRINGS[language];
  const { rtl } = LANGUAGES[language];

  const html = `<!DOCTYPE html>
<html lang="${language === "ary" ? "ar" : language}" dir="${rtl ? "rtl" : "ltr"}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex">
<title>${esc(s.title)}</title>
<style>
  :root { --bg:#EDF1F5; --sheet:#FFFFFF; --ink:#0B1A3A; --muted:#4A5878; --electric:#0246F1; }
  @media (prefers-color-scheme: dark) { :root { --bg:#070D1C; --sheet:#0F1A33; --ink:#EEF2FA; --muted:#A3B0CC; --electric:#4C7DFF; } }
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:var(--bg); color:var(--ink);
    font-family:-apple-system,"Segoe UI",Roboto,"Noto Sans Arabic",Arial,sans-serif; padding:16px; box-sizing:border-box; }
  main { max-width:420px; width:100%; background:var(--sheet); border-radius:24px; padding:28px 24px; text-align:center; }
  h1 { font-size:22px; margin:0 0 10px; }
  p { color:var(--muted); font-size:15px; line-height:22px; margin:0 0 22px; }
  a { display:block; background:var(--electric); color:#fff; text-decoration:none; font-weight:700; font-size:17px; padding:15px; border-radius:999px; }
</style>
</head>
<body>
<main>
  <h1>${esc(s.title)}</h1>
  <p>${esc(s.body)}</p>
  <a href="${esc(target)}">${esc(s.button)}</a>
</main>
<script>setTimeout(function(){ location.href = ${JSON.stringify(target)}; }, 50);</script>
</body>
</html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
