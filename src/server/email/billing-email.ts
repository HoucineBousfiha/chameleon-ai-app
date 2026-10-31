import { LANGUAGES, type AppLanguage } from "@/i18n/languages";

// Billing emails (Resend): a receipt for each purchase (subscription
// started, renewed, credit pack), and notices for a refund, auto-renewal
// turned off and a payment problem. Sent only from verified RevenueCat
// events (src/server/billing/receipts.ts), once per event. Same look as
// the other emails (src/server/email/ready-email.ts). The store (Apple,
// Google) is the seller and sends its own official receipt; this one says
// what the purchase means in Chameleon AI: the plan, the AI credits, the
// dates, and how to manage it.

export const BILLING_EMAIL_KINDS = [
  "subscribed",
  "renewed",
  "credits",
  "refunded",
  "cancelled",
  "billing_issue",
] as const;
export type BillingEmailKind = (typeof BILLING_EMAIL_KINDS)[number];

/** What the email shows; every field is optional except the kind. */
export type BillingEmailData = {
  kind: BillingEmailKind;
  language: AppLanguage;
  plan: "weekly" | "yearly" | null;
  /** AI credits per period (plans) or in the pack. */
  credits: number | null;
  /** What was paid (or refunded), in the person's currency. */
  amount: { value: number; currency: string } | null;
  purchasedAt: string | null;
  /** Next renewal (receipts), end of access (cancelled), grace end (billing issue). */
  until: string | null;
  store: string | null;
  orderId: string | null;
  account: string;
  /** Sandbox / Test Store: nothing was charged. */
  test: boolean;
  assetsEndpoint: string;
  /** Opens Plan & credits in the app (src/server/app-links.ts); null: no button. */
  link: string | null;
};

const C = {
  canvas: "#EDF1F5",
  sheet: "#FFFFFF",
  electric: "#0246F1",
  ink: "#0B1A3A",
  muted: "#4A5878",
  line: "#DCE4EE",
  select: "#EEF3FE",
  danger: "#D92D20",
};

type Kind = { subject: string; title: string; intro: string };
type Strings = Record<BillingEmailKind, Kind> & {
  rows: {
    item: string;
    amount: string;
    refunded: string;
    billing: string;
    includes: string;
    date: string;
    renews: string;
    accessUntil: string;
    graceUntil: string;
    store: string;
    order: string;
    account: string;
  };
  weekly: string;
  yearly: string;
  oneTime: string;
  planName: (plan: string) => string;
  perWeek: (n: string) => string;
  perMonth: (n: string) => string;
  pack: (n: string) => string;
  creditsAdded: (n: string) => string;
  test: string;
  storeReceipt: (store: string) => string;
  manage: (store: string) => string;
  button: string;
  footer: string;
};

const STORE_NAMES: Record<string, string> = {
  APP_STORE: "App Store",
  MAC_APP_STORE: "App Store",
  PLAY_STORE: "Google Play",
  TEST_STORE: "Test Store",
  app_store: "App Store",
  play_store: "Google Play",
  test_store: "Test Store",
};

const STRINGS: Record<AppLanguage, Strings> = {
  en: {
    subscribed: {
      subject: "Your Chameleon AI subscription is active",
      title: "Your subscription is active",
      intro: "Thank you for subscribing. Your AI credits are ready to use.",
    },
    renewed: {
      subject: "Your Chameleon AI subscription renewed",
      title: "Your subscription renewed",
      intro: "Your plan renewed and your new AI credits are ready.",
    },
    credits: {
      subject: "Your AI credits were added",
      title: "Your AI credits were added",
      intro: "Thank you for your purchase. The credits are already on your account.",
    },
    refunded: {
      subject: "Your refund was processed",
      title: "Your refund was processed",
      intro: "The store refunded this purchase. Credits it gave that weren’t used were removed.",
    },
    cancelled: {
      subject: "Your subscription won’t renew",
      title: "Your subscription won’t renew",
      intro: "Auto-renewal is off. You keep your plan and its credits until the end of the period you paid for.",
    },
    billing_issue: {
      subject: "There’s a problem with your payment",
      title: "There’s a problem with your payment",
      intro: "The store couldn’t renew your subscription. Update your payment method in your store account to keep your plan.",
    },
    rows: {
      item: "Item",
      amount: "Amount",
      refunded: "Refunded",
      billing: "Billing",
      includes: "Includes",
      date: "Date",
      renews: "Next renewal",
      accessUntil: "Access until",
      graceUntil: "Access kept until",
      store: "Paid through",
      order: "Order ID",
      account: "Account",
    },
    weekly: "Weekly, renews automatically",
    yearly: "Yearly, renews automatically",
    oneTime: "One-time purchase",
    planName: (plan) => `Chameleon AI ${plan}`,
    perWeek: (n) => `${n} AI credits every week`,
    perMonth: (n) => `${n} AI credits every month`,
    pack: (n) => `${n} AI credits`,
    creditsAdded: (n) => `${n} AI credits added, never expire`,
    test: "Test purchase: nothing was charged.",
    storeReceipt: (store) => `${store} also sends you its official receipt.`,
    manage: (store) => `To change or cancel your plan, go to your ${store} account settings.`,
    button: "Open Plan & credits",
    footer: "You received this email because of a purchase on your Chameleon AI account.",
  },
  fr: {
    subscribed: {
      subject: "Votre abonnement Chameleon AI est actif",
      title: "Votre abonnement est actif",
      intro: "Merci pour votre abonnement. Vos crédits IA sont prêts.",
    },
    renewed: {
      subject: "Votre abonnement Chameleon AI a été renouvelé",
      title: "Votre abonnement a été renouvelé",
      intro: "Votre abonnement a été renouvelé et vos nouveaux crédits IA sont prêts.",
    },
    credits: {
      subject: "Vos crédits IA ont été ajoutés",
      title: "Vos crédits IA ont été ajoutés",
      intro: "Merci pour votre achat. Les crédits sont déjà sur votre compte.",
    },
    refunded: {
      subject: "Votre remboursement a été effectué",
      title: "Votre remboursement a été effectué",
      intro: "Le store a remboursé cet achat. Les crédits non utilisés qu’il avait donnés ont été retirés.",
    },
    cancelled: {
      subject: "Votre abonnement ne sera pas renouvelé",
      title: "Votre abonnement ne sera pas renouvelé",
      intro: "Le renouvellement automatique est désactivé. Vous gardez votre abonnement et ses crédits jusqu’à la fin de la période payée.",
    },
    billing_issue: {
      subject: "Un problème est survenu avec votre paiement",
      title: "Un problème est survenu avec votre paiement",
      intro: "Le store n’a pas pu renouveler votre abonnement. Mettez à jour votre moyen de paiement dans votre compte pour le garder.",
    },
    rows: {
      item: "Article",
      amount: "Montant",
      refunded: "Remboursé",
      billing: "Facturation",
      includes: "Inclus",
      date: "Date",
      renews: "Prochain renouvellement",
      accessUntil: "Accès jusqu’au",
      graceUntil: "Accès conservé jusqu’au",
      store: "Payé via",
      order: "N° de commande",
      account: "Compte",
    },
    weekly: "Hebdomadaire, renouvelé automatiquement",
    yearly: "Annuel, renouvelé automatiquement",
    oneTime: "Achat unique",
    planName: (plan) => `Chameleon AI ${plan}`,
    perWeek: (n) => `${n} crédits IA chaque semaine`,
    perMonth: (n) => `${n} crédits IA chaque mois`,
    pack: (n) => `${n} crédits IA`,
    creditsAdded: (n) => `${n} crédits IA ajoutés, sans expiration`,
    test: "Achat de test : rien n’a été débité.",
    storeReceipt: (store) => `${store} vous envoie aussi son reçu officiel.`,
    manage: (store) => `Pour modifier ou résilier votre abonnement, allez dans les réglages de votre compte ${store}.`,
    button: "Ouvrir Abonnement et crédits",
    footer: "Vous recevez cet e-mail suite à un achat sur votre compte Chameleon AI.",
  },
  ar: {
    subscribed: {
      subject: "اشتراكك في Chameleon AI مفعّل",
      title: "اشتراكك مفعّل",
      intro: "شكرًا لاشتراكك. أرصدة الذكاء الاصطناعي جاهزة للاستخدام.",
    },
    renewed: {
      subject: "تم تجديد اشتراكك في Chameleon AI",
      title: "تم تجديد اشتراكك",
      intro: "تم تجديد اشتراكك وأرصدتك الجديدة جاهزة.",
    },
    credits: {
      subject: "أُضيفت أرصدة الذكاء الاصطناعي",
      title: "أُضيفت أرصدة الذكاء الاصطناعي",
      intro: "شكرًا لشرائك. الأرصدة موجودة في حسابك الآن.",
    },
    refunded: {
      subject: "تمّت معالجة استرداد المبلغ",
      title: "تمّت معالجة استرداد المبلغ",
      intro: "استرد المتجر قيمة هذا الشراء. أُزيلت الأرصدة غير المستخدمة التي منحها.",
    },
    cancelled: {
      subject: "لن يتجدد اشتراكك",
      title: "لن يتجدد اشتراكك",
      intro: "التجديد التلقائي متوقف. تحتفظ باشتراكك وأرصدته حتى نهاية الفترة المدفوعة.",
    },
    billing_issue: {
      subject: "هناك مشكلة في الدفع",
      title: "هناك مشكلة في الدفع",
      intro: "تعذّر على المتجر تجديد اشتراكك. حدّث وسيلة الدفع في حسابك بالمتجر للحفاظ على اشتراكك.",
    },
    rows: {
      item: "المنتج",
      amount: "المبلغ",
      refunded: "المبلغ المسترد",
      billing: "الفوترة",
      includes: "يشمل",
      date: "التاريخ",
      renews: "التجديد القادم",
      accessUntil: "الوصول متاح حتى",
      graceUntil: "يبقى الوصول متاحًا حتى",
      store: "تم الدفع عبر",
      order: "رقم الطلب",
      account: "الحساب",
    },
    weekly: "أسبوعي، يتجدد تلقائيًا",
    yearly: "سنوي، يتجدد تلقائيًا",
    oneTime: "شراء لمرة واحدة",
    planName: (plan) => `Chameleon AI ${plan}`,
    perWeek: (n) => `أرصدة الذكاء الاصطناعي: ${n} كل أسبوع`,
    perMonth: (n) => `أرصدة الذكاء الاصطناعي: ${n} كل شهر`,
    pack: (n) => `أرصدة الذكاء الاصطناعي: ${n}`,
    creditsAdded: (n) => `أرصدة مضافة: ${n}، لا تنتهي صلاحيتها`,
    test: "شراء تجريبي: لم يُخصم أي مبلغ.",
    storeReceipt: (store) => `يرسل لك ${store} أيضًا إيصاله الرسمي.`,
    manage: (store) => `لتغيير اشتراكك أو إلغائه، انتقل إلى إعدادات حسابك في ${store}.`,
    button: "افتح الاشتراك والأرصدة",
    footer: "وصلك هذا البريد بسبب عملية شراء في حسابك على Chameleon AI.",
  },
  ary: {
    subscribed: {
      subject: "الاشتراك ديالك فـ Chameleon AI خدام",
      title: "الاشتراك ديالك خدام",
      intro: "شكرا على الاشتراك. الكريديات ديال الذكاء الاصطناعي واجدين.",
    },
    renewed: {
      subject: "الاشتراك ديالك فـ Chameleon AI تجدد",
      title: "الاشتراك ديالك تجدد",
      intro: "الاشتراك ديالك تجدد والكريديات الجداد واجدين.",
    },
    credits: {
      subject: "الكريديات ديال الذكاء الاصطناعي تزادو",
      title: "الكريديات ديال الذكاء الاصطناعي تزادو",
      intro: "شكرا على الشرية. الكريديات راهم فالحساب ديالك.",
    },
    refunded: {
      subject: "الفلوس ترجعو ليك",
      title: "الفلوس ترجعو ليك",
      intro: "المتجر رجّع ليك الفلوس ديال هاد الشرية. الكريديات اللي ما تستعملوش تحيّدو.",
    },
    cancelled: {
      subject: "الاشتراك ديالك ما غاديش يتجدد",
      title: "الاشتراك ديالك ما غاديش يتجدد",
      intro: "التجديد الأوتوماتيكي مطفي. كتبقى عندك الاشتراك والكريديات ديالو حتى تسالي المدة اللي خلصتي.",
    },
    billing_issue: {
      subject: "كاين مشكل فالخلاص",
      title: "كاين مشكل فالخلاص",
      intro: "المتجر ما قدرش يجدد الاشتراك ديالك. بدّل طريقة الخلاص فالحساب ديالك فالمتجر باش يبقى عندك الاشتراك.",
    },
    rows: {
      item: "المنتوج",
      amount: "المبلغ",
      refunded: "المبلغ اللي ترجع",
      billing: "الخلاص",
      includes: "فيه",
      date: "التاريخ",
      renews: "التجديد الجاي",
      accessUntil: "الوصول حتى لـ",
      graceUntil: "الوصول كيبقى حتى لـ",
      store: "خلصتي عبر",
      order: "رقم الطلب",
      account: "الحساب",
    },
    weekly: "كل سيمانة، كيتجدد بوحدو",
    yearly: "كل عام، كيتجدد بوحدو",
    oneTime: "شرية وحدة",
    planName: (plan) => `Chameleon AI ${plan}`,
    perWeek: (n) => `كريديات الذكاء الاصطناعي: ${n} كل سيمانة`,
    perMonth: (n) => `كريديات الذكاء الاصطناعي: ${n} كل شهر`,
    pack: (n) => `كريديات الذكاء الاصطناعي: ${n}`,
    creditsAdded: (n) => `كريديات تزادو: ${n}، ما كيساليوش`,
    test: "شرية تجريبية: ما تقطع حتى درهم.",
    storeReceipt: (store) => `${store} حتى هو كيصيفط ليك الوصل الرسمي ديالو.`,
    manage: (store) => `باش تبدّل ولا تلغي الاشتراك، سير للإعدادات ديال الحساب ديالك فـ ${store}.`,
    button: "حلّ الاشتراك والكريديات",
    footer: "وصلاتك هاد الرسالة بسبب شرية فالحساب ديالك فـ Chameleon AI.",
  },
};

/** Plan names as the app shows them (Settings → Plan & credits). */
const PLAN_NAMES: Record<AppLanguage, Record<"weekly" | "yearly", string>> = {
  en: { weekly: "Weekly", yearly: "Yearly" },
  fr: { weekly: "Hebdomadaire", yearly: "Annuel" },
  ar: { weekly: "أسبوعي", yearly: "سنوي" },
  ary: { weekly: "سيمانة بسيمانة", yearly: "عام بعام" },
};

const esc = (text: string) =>
  text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export function billingEmail(d: BillingEmailData) {
  const language = STRINGS[d.language] ? d.language : "en";
  const s = STRINGS[language];
  const k = s[d.kind];
  const { rtl, locale } = LANGUAGES[language];
  const dir = rtl ? "rtl" : "ltr";
  const align = rtl ? "right" : "left";
  const end = rtl ? "left" : "right";
  const num = (n: number) => new Intl.NumberFormat(locale).format(n);
  const date = (iso: string) =>
    new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(iso));
  const money = (value: number, currency: string) => {
    try {
      return new Intl.NumberFormat(locale, { style: "currency", currency }).format(value);
    } catch {
      return `${num(value)} ${currency}`;
    }
  };
  const store = d.store ? (STORE_NAMES[d.store] ?? d.store) : null;
  const storeForText = store && store !== "Test Store" ? store : "App Store / Google Play";

  // The receipt's rows: only what's known.
  const rows: [string, string][] = [];
  if (d.plan) rows.push([s.rows.item, s.planName(PLAN_NAMES[language][d.plan])]);
  else if (d.credits !== null) rows.push([s.rows.item, s.pack(num(d.credits))]);
  if (d.amount && d.kind !== "cancelled" && d.kind !== "billing_issue") {
    rows.push([
      d.kind === "refunded" ? s.rows.refunded : s.rows.amount,
      money(Math.abs(d.amount.value), d.amount.currency),
    ]);
  }
  if (d.kind === "subscribed" || d.kind === "renewed") {
    if (d.plan) rows.push([s.rows.billing, d.plan === "weekly" ? s.weekly : s.yearly]);
    if (d.credits !== null && d.plan) {
      rows.push([s.rows.includes, d.plan === "weekly" ? s.perWeek(num(d.credits)) : s.perMonth(num(d.credits))]);
    }
  }
  if (d.kind === "credits") {
    rows.push([s.rows.billing, s.oneTime]);
    if (d.credits !== null) rows.push([s.rows.includes, s.creditsAdded(num(d.credits))]);
  }
  if (d.purchasedAt && d.kind !== "cancelled" && d.kind !== "billing_issue") {
    rows.push([s.rows.date, date(d.purchasedAt)]);
  }
  if (d.until) {
    if (d.kind === "subscribed" || d.kind === "renewed") rows.push([s.rows.renews, date(d.until)]);
    if (d.kind === "cancelled") rows.push([s.rows.accessUntil, date(d.until)]);
    if (d.kind === "billing_issue") rows.push([s.rows.graceUntil, date(d.until)]);
  }
  if (store) rows.push([s.rows.store, store]);
  if (d.orderId) rows.push([s.rows.order, d.orderId]);
  rows.push([s.rows.account, d.account]);

  const notes = [
    d.test ? s.test : null,
    !d.test && (d.kind === "subscribed" || d.kind === "renewed" || d.kind === "credits") && store
      ? s.storeReceipt(store)
      : null,
    d.plan && d.kind !== "refunded" ? s.manage(storeForText) : null,
  ].filter((n): n is string => !!n);

  const logo = `${d.assetsEndpoint.replace(/\/+$/, "")}/app-assets/brand/chameleon-horizontal-white.svg?tr=f-png,w-360`;
  const accent = d.kind === "billing_issue" ? C.danger : C.electric;
  const table = rows
    .map(
      ([label, value], i) => `<tr>
            <td style="padding:11px 14px;font-size:14px;line-height:20px;color:${C.muted};${i ? `border-top:1px solid ${C.line};` : ""}text-align:${align}">${esc(label)}</td>
            <td style="padding:11px 14px;font-size:14px;line-height:20px;font-weight:600;color:${C.ink};${i ? `border-top:1px solid ${C.line};` : ""}text-align:${end};word-break:break-word">${esc(value)}</td>
          </tr>`,
    )
    .join("\n");

  const html = `<!DOCTYPE html>
<html lang="${language === "ary" ? "ar" : language}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(k.title)}</title></head>
<body style="margin:0;padding:0;background:${C.canvas};font-family:-apple-system,'Segoe UI',Roboto,'Noto Sans Arabic',Arial,sans-serif;color:${C.ink}">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${C.canvas};padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background:${C.sheet};border-radius:20px;overflow:hidden" dir="${dir}">
        <tr><td style="background:${C.electric};padding:22px 24px;text-align:${align}">
          <img src="${logo}" width="180" alt="Chameleon AI" style="display:block;border:0;height:auto;${rtl ? "margin-left:auto" : ""}">
        </td></tr>
        <tr><td style="padding:24px 24px 8px;text-align:${align}">
          <h1 style="margin:0 0 10px;font-size:22px;line-height:28px;color:${accent}">${esc(k.title)}</h1>
          <p style="margin:0;font-size:15px;line-height:22px;color:${C.ink}">${esc(k.intro)}</p>
        </td></tr>
        <tr><td style="padding:16px 24px 4px">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:${C.select};border:1px solid ${C.line};border-radius:14px" dir="${dir}">
          ${table}
          </table>
        </td></tr>
        <tr><td style="padding:12px 24px 0;text-align:${align}">
          ${notes.map((n) => `<p style="margin:0 0 6px;font-size:13px;line-height:19px;color:${C.muted}">${esc(n)}</p>`).join("\n          ")}
          ${
            d.link
              ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:14px 0 6px;${rtl ? "margin-left:auto" : ""}"><tr><td style="background:${C.electric};border-radius:999px">
            <a href="${esc(d.link)}" style="display:inline-block;padding:13px 26px;font-size:15px;font-weight:700;color:#FFFFFF;text-decoration:none;border-radius:999px">${esc(s.button)}</a>
          </td></tr></table>`
              : ""
          }
        </td></tr>
        <tr><td style="padding:18px 24px 0"></td></tr>
        <tr><td style="background:${C.canvas};padding:16px 24px;text-align:${align};font-size:12px;line-height:18px;color:${C.muted}">
          <strong style="color:${C.ink}">Chameleon AI</strong> · Incident Guide<br>${esc(s.footer)}
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;

  const text = [
    k.title,
    "",
    k.intro,
    "",
    ...rows.map(([label, value]) => `${label}: ${value}`),
    "",
    ...notes,
    ...(d.link ? ["", `${s.button}: ${d.link}`] : []),
    "",
    s.footer,
  ].join("\n");
  return { subject: k.subject, html, text };
}
