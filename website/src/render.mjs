// Page templates. Every page is rendered once per language from the content
// files; nothing here holds user-facing text of its own.

import { icon } from "./icons.mjs";
import { SITE, ROUTES, LANGS, href, abs } from "./site.mjs";

// The brand name never breaks across lines.
const esc = (s) =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/Chameleon AI/g, "Chameleon\u00A0AI");

// Content strings may carry {contact}, {privacy}… placeholders for links.
const link = (t, s) =>
  s.replace(/\{(contact|privacy|terms|security|deleteAccount|faq|features)\}/g, (_, k) => href(t.lang, k));

const mailto = (subject) =>
  `mailto:${SITE.email}${subject ? `?subject=${encodeURIComponent(`Chameleon AI · ${subject}`)}` : ""}`;

// ---------------------------------------------------------------- layout

function head(t, page, { title, description, jsonld = [] }) {
  const url = abs(t.lang, page);
  const alternates = LANGS.map(
    (l) => `<link rel="alternate" hreflang="${l}" href="${abs(l, page)}">`,
  ).join("");
  const fullTitle = page === "home" ? t.meta.title : `${title} · Chameleon AI`;
  const desc = description ?? t.meta.description;
  return `<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${url}">
${alternates}<link rel="alternate" hreflang="x-default" href="${abs("en", page)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Chameleon AI">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${SITE.url}/og-image.png">
<meta property="og:locale" content="${{ en: "en_US", fr: "fr_FR", ar: "ar_AR" }[t.lang]}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#EDF1F5" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#0A1228" media="(prefers-color-scheme: dark)">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">
${
  t.dir === "rtl"
    ? `<link rel="preload" href="/fonts/IBMPlexSansArabic-Regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/IBMPlexSansArabic-Bold.woff2" as="font" type="font/woff2" crossorigin>`
    : `<link rel="preload" href="/fonts/PlusJakartaSans-Regular.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/PlusJakartaSans-Bold.woff2" as="font" type="font/woff2" crossorigin>`
}
<link rel="stylesheet" href="/styles.css?v=${SITE.version}">
<script>try{var m=new URLSearchParams(location.search).get("theme")||localStorage.getItem("theme");if(m==="light"||m==="dark")document.documentElement.dataset.theme=m}catch(e){}</script>
${jsonld.map((j) => `<script type="application/ld+json">${JSON.stringify(j)}</script>`).join("\n")}
</head>`;
}

function themeSwitch(t, id) {
  const opt = (value, label, ic) =>
    `<button type="button" class="seg-btn" data-theme-set="${value}" aria-pressed="false" title="${esc(label)}">${icon(ic, { size: 18 })}<span class="sr-only">${esc(label)}</span></button>`;
  return `<div class="seg" role="group" aria-label="${esc(t.common.theme)}" id="${id}">${opt("system", t.common.themeSystem, "system")}${opt("light", t.common.themeLight, "sun")}${opt("dark", t.common.themeDark, "moon")}</div>`;
}

function langMenu(t, page, all) {
  const items = LANGS.map((l) => {
    const c = all[l];
    const cur = l === t.lang;
    return `<li><a href="${href(l, page)}" hreflang="${l}" lang="${l}"${cur ? ' aria-current="true"' : ""} data-lang-set="${l}">${esc(c.name)}${cur ? icon("tick", { size: 16 }) : ""}</a></li>`;
  }).join("");
  return `<details class="menu lang-menu">
<summary aria-label="${esc(t.common.language)}">${icon("globe", { size: 18 })}<span>${esc(t.short)}</span></summary>
<ul class="menu-list" role="list">${items}</ul>
</details>`;
}

function langLinks(t, page, all) {
  return LANGS.map((l) => {
    const cur = l === t.lang;
    return `<a class="chip${cur ? " is-on" : ""}" href="${href(l, page)}" hreflang="${l}" lang="${l}"${cur ? ' aria-current="true"' : ""} data-lang-set="${l}">${esc(all[l].name)}</a>`;
  }).join("");
}

function logo(cls = "") {
  return `<span class="logo ${cls}" dir="ltr">${SITE.logoSvg}</span>`;
}

function header(t, page, all) {
  const nav = ["features", "security", "faq", "about", "contact"];
  const links = nav
    .map((k) => `<a href="${href(t.lang, k)}"${k === page ? ' aria-current="page"' : ""}>${esc(t.nav[k])}</a>`)
    .join("");
  return `<a class="skip" href="#main">${esc(t.common.skip)}</a>
<header class="site-header" data-header>
<div class="wrap bar">
<a class="brand" href="${href(t.lang, "home")}" aria-label="Chameleon AI">${logo()}</a>
<nav class="primary" aria-label="${esc(t.common.menu)}">${links}</nav>
<div class="tools">
${themeSwitch(t, "theme-header")}
${langMenu(t, page, all)}
<a class="btn btn-primary btn-sm hide-sm" href="${href(t.lang, "home")}#download">${esc(t.common.getApp)}</a>
<button type="button" class="icon-btn show-sm" data-menu-open aria-controls="mobile-nav" aria-expanded="false">${icon("menu")}<span class="sr-only">${esc(t.common.menu)}</span></button>
</div>
</div>
<div class="mobile-nav" id="mobile-nav" hidden>
<nav aria-label="${esc(t.common.menu)}">${links}</nav>
<div class="mobile-row"><span class="label">${esc(t.common.language)}</span><div class="chips">${langLinks(t, page, all)}</div></div>
<div class="mobile-row"><span class="label">${esc(t.common.theme)}</span>${themeSwitch(t, "theme-mobile")}</div>
<a class="btn btn-primary btn-block" href="${href(t.lang, "home")}#download">${esc(t.common.getApp)}</a>
</div>
</header>`;
}

function footer(t, page, all) {
  const col = (title, keys) =>
    `<div class="f-col"><h2 class="f-title">${esc(title)}</h2><ul role="list">${keys
      .map(([k, hash]) => `<li><a href="${href(t.lang, k)}${hash ?? ""}">${esc(t.nav[hash ? "howItWorks" : k])}</a></li>`)
      .join("")}</ul></div>`;
  return `<footer class="site-footer">
<div class="wrap">
<div class="f-top">
<div class="f-brand">
<a href="${href(t.lang, "home")}" aria-label="Chameleon AI">${logo()}</a>
<p>${esc(t.footer.tagline)}</p>
<a class="f-mail" href="${mailto()}">${icon("mail", { size: 18 })}<span dir="ltr">${SITE.email}</span></a>
</div>
${col(t.footer.product, [["features"], ["security"], ["home", "#how"], ["faq"]])}
${col(t.footer.company, [["about"], ["contact"]])}
${col(t.footer.legal, [["privacy"], ["terms"], ["disclaimer"], ["deleteAccount"]])}
</div>
<div class="f-prefs">
<div class="chips">${langLinks(t, page, all)}</div>
${themeSwitch(t, "theme-footer")}
</div>
<div class="f-bottom">
<p class="f-note">${esc(t.footer.note)}</p>
<p>${esc(t.footer.rights)}</p>
</div>
</div>
</footer>`;
}

export function layout(t, all, page, opts, body) {
  const scripts = (opts.scripts ?? []).map((s) => `<script src="/${s}?v=${SITE.version}" defer></script>\n`).join("");
  return `<!doctype html>
<html lang="${t.lang}" dir="${t.dir}">
${head(t, page, opts)}
<body class="page-${page}">
${header(t, page, all)}
<main id="main">
${body}
</main>
${footer(t, page, all)}
<script src="/vendor/lottie_light.min.js?v=${SITE.version}" defer></script>
<script src="/site.js?v=${SITE.version}" defer></script>
${scripts}</body>
</html>
`;
}

// ---------------------------------------------------------------- parts

function stores(t, cls = "") {
  const one = (ic, small, big) =>
    `<span class="store" role="img" aria-label="${esc(`${big} · ${t.common.comingSoon}`)}">${icon(ic, { size: 26 })}<span><small>${esc(small)}</small><strong>${esc(big)}</strong></span></span>`;
  return `<div class="stores ${cls}">${one("apple", t.common.downloadOn, t.common.appStore)}${one("play_store", t.common.getItOn, t.common.googlePlay)}</div>`;
}

function pageHero(t, title, lead, extra = "") {
  return `<section class="page-hero">
<div class="bloom" aria-hidden="true"><i></i><i></i><i></i></div>
<div class="wrap narrow reveal">
<h1>${title}</h1>
${lead ? `<p class="lead">${link(t, lead)}</p>` : ""}
${extra}
</div>
</section>`;
}

function lottie(name, alt = "") {
  return `<div class="lottie" data-lottie="${name}"${alt ? ` role="img" aria-label="${esc(alt)}"` : ' aria-hidden="true"'}>
<img class="still still-light" src="/img/${name}-light-still.svg" alt="" width="560" height="440" loading="lazy" decoding="async">
<img class="still still-dark" src="/img/${name}-dark-still.svg" alt="" width="560" height="440" loading="lazy" decoding="async">
</div>`;
}

function blocks(t, body) {
  return body
    .map((b) => {
      if (typeof b === "string") return `<p>${link(t, b)}</p>`;
      if (b.ul) return `<ul>${b.ul.map((li) => `<li>${link(t, li)}</li>`).join("")}</ul>`;
      if (b.dl)
        return `<dl class="dl">${b.dl.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${link(t, v)}</dd></div>`).join("")}</dl>`;
      throw new Error("Unknown block");
    })
    .join("");
}

function accordion(t, items, name) {
  return `<div class="faq-list">${items
    .map(
      (it) => `<details class="faq-item" name="${name}">
<summary><span>${esc(it.q)}</span><span class="faq-plus" aria-hidden="true">${icon("plus", { size: 18 })}</span></summary>
<div class="faq-a"><p>${link(t, it.a)}</p></div>
</details>`,
    )
    .join("")}</div>`;
}

// ---------------------------------------------------------------- mockups

const statusBar = `<div class="ph-status" dir="ltr"><span>9:41</span><span class="ph-island"></span><span class="ph-sys"><i></i><i></i><i></i></span></div>`;

function phone(inner, cls = "") {
  return `<div class="phone ${cls}" aria-hidden="true"><div class="ph-screen">${statusBar}${inner}</div></div>`;
}

function mockHome(m) {
  return phone(`<div class="ph-body">
<div class="ph-top"><span class="ph-logo" dir="ltr">${SITE.symbolSvg}</span><span class="ph-avatar"></span></div>
<div class="ph-strip">
<span class="ph-num">${icon("phone", { size: 14 })}${esc(m.police)}</span>
<span class="ph-num">${icon("phone", { size: 14 })}${esc(m.ambulance)}</span>
<span class="ph-num">${icon("phone", { size: 14 })}${esc(m.fire)}</span>
</div>
<div class="ph-record">
<span class="ph-rec-dot"><i></i></span>
<strong>${esc(m.record)}</strong>
<small>${esc(m.recordModes)}</small>
</div>
<p class="ph-privacy">${icon("lock", { size: 12 })}${esc(m.privacy)}</p>
<p class="ph-section">${esc(m.lastIncident)}</p>
<div class="ph-row">
<span class="ph-thumb"></span>
<span class="ph-row-text"><strong>${esc(m.incidentTitle)}</strong><small>${esc(m.incidentMeta)}</small></span>
<span class="ph-pill">${esc(m.reportReady)}</span>
</div>
</div>
<div class="ph-tabs"><span class="on">${icon("record", { size: 18 })}</span><span>${icon("doc", { size: 18 })}</span><span>${icon("system", { size: 18 })}</span></div>`, "ph-home");
}

function mockReport(m) {
  return phone(`<div class="ph-body">
<div class="ph-head"><span class="ph-back">${icon("chevron", { size: 16, cls: "mirror back" })}</span><strong>${esc(m.reportTitle)}</strong><span></span></div>
<div class="ph-card">
<p class="ph-label">${esc(m.summary)}</p>
<p class="ph-text">${esc(m.summaryText)}</p>
</div>
<div class="ph-card">
<p class="ph-label">${esc(m.keyMoments)}</p>
<div class="ph-moment"><span class="ph-time" dir="ltr">00:04</span><span><strong>${esc(m.moment1)}</strong><em class="ok">${esc(m.confirmed)}</em></span></div>
<div class="ph-moment"><span class="ph-time" dir="ltr">00:12</span><span><strong>${esc(m.moment2)}</strong><em class="ok">${esc(m.confirmed)}</em></span></div>
</div>
</div>
<div class="ph-bar"><span class="ph-cta">${icon("signpost", { size: 16 })}<span>${esc(m.whatNext)}</span>${icon("chevron", { size: 14, cls: "mirror" })}</span></div>`, "ph-report");
}

function mockNext(m) {
  const step = (txt, state) =>
    `<li class="${state}"><span class="ph-check">${state === "done" ? icon("tick", { size: 12 }) : ""}</span>${esc(txt)}</li>`;
  return phone(`<div class="ph-body">
<div class="ph-head"><span class="ph-back">${icon("chevron", { size: 16, cls: "mirror back" })}</span><strong>${esc(m.nextSteps)}</strong><span></span></div>
<p class="ph-progress-label">${esc(m.stepOf)}</p>
<div class="ph-progress"><i style="width:40%"></i></div>
<div class="ph-card ph-next">
<p class="ph-label accent">${esc(m.doNext)}</p>
<strong class="ph-title">${esc(m.stepTitle)}</strong>
<p class="ph-text">${esc(m.stepBody)}</p>
<span class="ph-start">${esc(m.start)}</span>
</div>
<p class="ph-section">${esc(m.allSteps)}</p>
<ol class="ph-steps">${step(m.step1, "done")}${step(m.step2, "now")}${step(m.step3, "")}${step(m.step4, "")}</ol>
<p class="ph-verified">${icon("check", { size: 13 })}${esc(m.verified)}</p>
</div>`, "ph-next-screen");
}

// ---------------------------------------------------------------- explainer

const EX_ICONS = ["video", "wave", "camera", "clock", "pin", "fingerprint", "lock", "key", "eyeoff", "eye", "bulb", "tick", "close", "pencil", "trash", "chat", "refresh", "shield", "bank", "search", "doc", "share", "building", "car", "bolt", "phone", "toggles", "grid", "sparkle"];

// The app's "How it works" explainer: the stage is drawn by /explainer.js.
function explainerSection(t) {
  const x = t.explainer;
  const keys = Object.keys(x.items);
  const first = x.items[keys[0]];
  const data = {
    lang: t.lang,
    dir: t.dir,
    text: x,
    mark: SITE.mark,
    icons: Object.fromEntries(EX_ICONS.map((n) => [n, icon(n)])),
  };
  const btn = (attr, ic, cls, labelText) =>
    `<button type="button" class="ex-btn" ${attr} aria-label="${esc(labelText)}">${icon(ic, { size: 20, cls })}</button>`;
  return `<section class="section explainer-section" id="explainer">
<div class="wrap">
<div class="section-head reveal"><h2>${esc(x.title)}</h2><p class="lead">${esc(x.lead)}</p></div>
<div class="explainer reveal" data-explainer>
<div class="ex-stage-col"><div class="ex-stage"><div class="ex-canvas" dir="ltr" aria-hidden="true"></div></div></div>
<div class="ex-side">
<div class="ex-progress" aria-hidden="true">${keys.map(() => "<span data-ex-seg></span>").join("")}</div>
<p class="label" data-ex-label>${esc(x.chapterLabel.replace("{current}", "1").replace("{total}", String(keys.length)))}</p>
<h3 class="ex-title" data-ex-title aria-live="polite">${esc(first.title)}</h3>
<p class="ex-body" data-ex-body>${esc(first.body)}</p>
<div class="ex-controls">
${btn("data-ex-back", "chevron", "back", x.back)}
<button type="button" class="ex-btn ex-play" data-ex-play aria-label="${esc(x.pause)}"><span data-icon-pause>${icon("pause", { size: 22 })}</span><span data-icon-play hidden>${icon("playfill", { size: 22 })}</span></button>
${btn("data-ex-next", "chevron", "mirror", x.next)}
</div>
<ol class="ex-list" role="list" aria-label="${esc(x.chapters)}">${keys
    .map((k, i) => `<li><button type="button" data-ex-go="${i}"><span class="ex-n">${i + 1}</span><span>${esc(x.items[k].title)}</span></button></li>`)
    .join("")}</ol>
</div>
</div>
</div>
<script type="application/json" id="explainer-data">${JSON.stringify(data).replace(/</g, "\\u003c")}</script>
</section>`;
}

// ---------------------------------------------------------------- pages

const FACETS = ["accident", "theft", "scam", "harassment", "dispute", "damage"];
const TYPE_ICONS = { accident: "alert", theft: "lock", scam: "flag", harassment: "shield", dispute: "scale", damage: "pin" };

export function homePage(t, all) {
  const h = t.home;
  const featureRow = (id, title, text, points, visual, flip = false) => `<section class="section" id="${id}">
<div class="wrap split${flip ? " flip" : ""}">
<div class="split-text reveal">
<h2>${esc(title)}</h2>
<p class="lead">${esc(text)}</p>
<ul class="ticks">${points.map((p) => `<li>${icon("tick", { size: 18 })}<span>${esc(p)}</span></li>`).join("")}</ul>
</div>
<div class="split-visual reveal">${visual}</div>
</div>
</section>`;

  const faqItems = [t.faq.groups[0].items[0], t.faq.groups[1].items[0], t.faq.groups[2].items[0], t.faq.groups[0].items[4], t.faq.groups[3].items[0]];

  const jsonld = [
    {
      "@context": "https://schema.org",
      "@type": "MobileApplication",
      name: "Chameleon AI: Incident Guide",
      operatingSystem: "iOS, Android",
      applicationCategory: "UtilitiesApplication",
      inLanguage: ["en", "fr", "ar"],
      description: t.meta.description,
      url: abs(t.lang, "home"),
      author: { "@type": "Person", name: "Houcine Bousfiha" },
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Chameleon AI",
      url: SITE.url,
      logo: `${SITE.url}/icon-512.png`,
      email: SITE.email,
    },
  ];

  const body = `<section class="hero">
<div class="bloom" aria-hidden="true"><i></i><i></i><i></i></div>
<div class="wrap hero-grid">
<div class="hero-text reveal">
<h1>${h.title}</h1>
<p class="lead">${esc(h.lead)}</p>
<div class="cta-row">
<a class="btn btn-primary btn-lg" href="#download">${esc(h.ctaPrimary)}</a>
<a class="btn btn-ghost btn-lg" href="#explainer">${esc(h.ctaSecondary)}${icon("arrow", { size: 18, cls: "mirror" })}</a>
</div>
<ul class="badges" role="list">${h.badges.map((b, i) => `<li>${icon(["offline", "lock", "globe"][i], { size: 16 })}${esc(b)}</li>`).join("")}</ul>
</div>
<div class="hero-visual reveal">
<div class="phones">${mockReport(t.mock)}${mockHome(t.mock)}${mockNext(t.mock)}</div>
</div>
</div>
</section>

<section class="section types">
<div class="wrap">
<div class="section-head reveal"><h2>${esc(h.typesTitle)}</h2><p class="lead">${esc(h.typesLead)}</p></div>
<ul class="type-grid" role="list">${h.types
    .map(
      (ty, i) => `<li class="type-card reveal" style="--facet: var(--facet-${i + 1})"><span class="type-icon">${icon(TYPE_ICONS[FACETS[i]], { size: 22 })}</span><h3>${esc(ty.name)}</h3><p>${esc(ty.text)}</p></li>`,
    )
    .join("")}</ul>
</div>
</section>

<section class="section how" id="how">
<div class="wrap">
<div class="section-head reveal"><h2>${esc(h.howTitle)}</h2><p class="lead">${esc(h.howLead)}</p></div>
<ol class="steps" role="list">${h.steps
    .map(
      (s, i) => `<li class="step reveal"><span class="step-num">${i + 1}</span><span class="step-icon">${icon(["record", "lock", "sparkle", "signpost"][i], { size: 22 })}</span><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`,
    )
    .join("")}</ol>
</div>
</section>

${explainerSection(t)}

${featureRow("capture", h.captureTitle, h.captureText, h.capturePoints, `<div class="visual-card">${lottie("intro-capture")}</div>`)}
${featureRow("report", h.reportTitle, h.reportText, h.reportPoints, `<div class="visual-card phone-card">${mockReport(t.mock)}</div>`, true)}
${featureRow("guide", h.guideTitle, h.guideText, h.guidePoints, `<div class="visual-card phone-card">${mockNext(t.mock)}</div>`)}

<section class="section band">
<div class="wrap">
<div class="section-head reveal"><h2>${esc(h.securityTitle)}</h2><p class="lead">${esc(h.securityText)}</p></div>
<ul class="grid-4" role="list">${h.securityPoints
    .map((p, i) => `<li class="band-card reveal">${icon(["shield", "fingerprint", "faceid", "bell"][i], { size: 26 })}<h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></li>`)
    .join("")}</ul>
<div class="center reveal"><a class="btn btn-light btn-lg" href="${href(t.lang, "security")}">${esc(h.securityCta)}${icon("arrow", { size: 18, cls: "mirror" })}</a></div>
</div>
</section>

<section class="section">
<div class="wrap split">
<div class="split-text reveal">
<h2>${esc(h.languagesTitle)}</h2>
<p class="lead">${esc(h.languagesText)}</p>
<ul class="lang-chips" role="list">${h.languages.map((l, i) => `<li lang="${["en", "fr", "ar"][i]}" dir="${i > 1 ? "rtl" : "ltr"}">${esc(l)}</li>`).join("")}</ul>
</div>
<div class="split-visual reveal"><div class="visual-card">${lottie("intro-guide")}</div></div>
</div>
</section>

<section class="section">
<div class="wrap narrow">
<div class="section-head reveal"><h2>${esc(h.faqTitle)}</h2></div>
<div class="reveal">${accordion(t, faqItems, "home-faq")}</div>
<div class="center reveal"><a class="btn btn-ghost" href="${href(t.lang, "faq")}">${esc(h.faqCta)}${icon("arrow", { size: 18, cls: "mirror" })}</a></div>
</div>
</section>

<section class="section download" id="download">
<div class="wrap">
<div class="download-card reveal">
<div class="bloom" aria-hidden="true"><i></i><i></i><i></i></div>
<span class="download-symbol" dir="ltr">${SITE.symbolSvg}</span>
<h2>${esc(h.downloadTitle)}</h2>
<p class="lead">${esc(h.downloadText)}</p>
${stores(t, "center")}
<a class="btn btn-primary btn-lg" href="${mailto(h.downloadNotify)}">${icon("bell", { size: 18 })}${esc(h.downloadNotify)}</a>
</div>
</div>
</section>`;
  return layout(t, all, "home", { jsonld, scripts: ["explainer.js"] }, body);
}

export function featuresPage(t, all) {
  const f = t.features;
  const nav = `<nav class="chips center" aria-label="${esc(f.title)}">${f.groups
    .map((g) => `<a class="chip" href="#${g.id}">${esc(g.title)}</a>`)
    .join("")}</nav>`;
  const body = `${pageHero(t, esc(f.title), f.lead, nav)}
<section class="section tight"><div class="wrap"><div class="visual-card wide reveal">${lottie("analyzing", t.mock.analyzing)}</div></div></section>
${f.groups
  .map(
    (g, gi) => `<section class="section feature-group" id="${g.id}">
<div class="wrap">
<div class="section-head start reveal"><span class="group-num">0${gi + 1}</span><h2>${esc(g.title)}</h2><p class="lead">${esc(g.intro)}</p></div>
<ul class="card-grid" role="list">${g.items
      .map((it) => `<li class="card reveal"><span class="card-icon">${icon(it.icon, { size: 22 })}</span><h3>${esc(it.title)}</h3><p>${esc(it.text)}</p></li>`)
      .join("")}</ul>
</div>
</section>`,
  )
  .join("")}
<section class="section"><div class="wrap narrow"><div class="callout reveal">${icon("system", { size: 26 })}<div><h2 class="h3">${esc(f.platformsTitle)}</h2><p>${esc(f.platformsText)}</p></div></div></div></section>`;
  return layout(t, all, "features", { title: t.nav.features, description: f.lead }, body);
}

export function securityPage(t, all) {
  const s = t.security;
  const body = `${pageHero(t, esc(s.title), s.lead)}
<section class="section tight">
<div class="wrap">
<div class="section-head reveal"><h2>${esc(s.principlesTitle)}</h2></div>
<ul class="grid-4" role="list">${s.principles
    .map((p, i) => `<li class="card reveal"><span class="card-icon">${icon(["lock", "key", "pin", "shield"][i], { size: 22 })}</span><h3>${esc(p.title)}</h3><p>${esc(p.text)}</p></li>`)
    .join("")}</ul>
</div>
</section>
<section class="section band">
<div class="wrap narrow">
<div class="section-head reveal"><h2>${esc(s.flowTitle)}</h2></div>
<ol class="flow" role="list">${s.flow
    .map((st, i) => `<li class="flow-step reveal"><span class="flow-dot">${icon(["camera", "lock", "key", "share", "sparkle"][i], { size: 20 })}</span><div><h3>${esc(st.title)}</h3><p>${esc(st.text)}</p></div></li>`)
    .join("")}</ol>
</div>
</section>
<section class="section">
<div class="wrap">
<div class="section-head reveal"><h2>${esc(s.detailsTitle)}</h2></div>
<ul class="card-grid" role="list">${s.details
    .map((d, i) => `<li class="card reveal"><span class="card-icon">${icon(["history", "key", "faceid", "bell", "check", "shield"][i], { size: 22 })}</span><h3>${esc(d.title)}</h3><p>${esc(d.text)}</p></li>`)
    .join("")}</ul>
</div>
</section>
<section class="section tight">
<div class="wrap narrow">
<div class="callout reveal">${icon("sparkle", { size: 26 })}<div><h2 class="h3">${esc(s.aiTitle)}</h2><p>${esc(s.aiText)}</p></div></div>
<div class="center reveal"><a class="btn btn-primary btn-lg" href="${href(t.lang, "privacy")}">${esc(s.policyCta)}${icon("arrow", { size: 18, cls: "mirror" })}</a></div>
</div>
</section>`;
  return layout(t, all, "security", { title: t.nav.security, description: s.lead }, body);
}

export function faqPage(t, all) {
  const f = t.faq;
  const strip = (s) => s.replace(/<[^>]+>/g, "").replace(/\{[a-zA-Z]+\}/g, "");
  const jsonld = [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      inLanguage: t.lang,
      mainEntity: f.groups.flatMap((g) =>
        g.items.map((it) => ({ "@type": "Question", name: it.q, acceptedAnswer: { "@type": "Answer", text: strip(it.a) } })),
      ),
    },
  ];
  const body = `${pageHero(t, esc(f.title), f.lead)}
<section class="section tight">
<div class="wrap narrow">
${f.groups
  .map((g, i) => `<div class="faq-group reveal"><h2 class="h3">${esc(g.title)}</h2>${accordion(t, g.items, `faq-${i}`)}</div>`)
  .join("")}
</div>
</section>`;
  return layout(t, all, "faq", { title: t.nav.faq, description: strip(f.lead), jsonld }, body);
}

export function aboutPage(t, all) {
  const a = t.about;
  const body = `${pageHero(t, esc(a.title), a.lead)}
<section class="section tight">
<div class="wrap split">
<div class="split-text reveal prose">
<h2>${esc(a.storyTitle)}</h2>
${a.story.map((p) => `<p>${esc(p)}</p>`).join("")}
</div>
<div class="split-visual reveal"><div class="visual-card">${lottie("intro-capture")}</div></div>
</div>
</section>
<section class="section band">
<div class="wrap split flip">
<div class="split-text reveal">
<h2>${esc(a.nameTitle)}</h2>
<p class="lead">${esc(a.nameText)}</p>
</div>
<div class="split-visual reveal"><span class="big-symbol" dir="ltr">${SITE.symbolSvg}</span></div>
</div>
</section>
<section class="section">
<div class="wrap">
<div class="section-head reveal"><h2>${esc(a.valuesTitle)}</h2></div>
<ul class="grid-4" role="list">${a.values
    .map((v, i) => `<li class="card reveal"><span class="card-icon">${icon(["lock", "scale", "check", "globe"][i], { size: 22 })}</span><h3>${esc(v.title)}</h3><p>${esc(v.text)}</p></li>`)
    .join("")}</ul>
</div>
</section>
<section class="section tight">
<div class="wrap narrow">
<div class="callout reveal">${icon("spark", { size: 26 })}<div><h2 class="h3">${esc(a.teamTitle)}</h2><p>${esc(a.teamText)}</p>
<p class="founder-label">${esc(a.findMe)}</p>
<ul class="founder-links" role="list">
<li><a href="${SITE.founder.github}" rel="me noopener" target="_blank">${icon("github", { size: 18 })}<span>GitHub</span></a></li>
<li><a href="${SITE.founder.linkedin}" rel="me noopener" target="_blank">${icon("linkedin", { size: 18 })}<span>LinkedIn</span></a></li>
<li><a href="mailto:${SITE.founder.email}">${icon("mail", { size: 18 })}<span>${esc(a.email)}</span><span class="founder-mail" dir="ltr">${SITE.founder.email}</span></a></li>
</ul></div></div>
<div class="center reveal"><a class="btn btn-primary btn-lg" href="${href(t.lang, "contact")}">${esc(a.cta)}${icon("arrow", { size: 18, cls: "mirror" })}</a></div>
</div>
</section>`;
  return layout(t, all, "about", { title: t.nav.about, description: a.lead }, body);
}

export function contactPage(t, all) {
  const c = t.contact;
  const body = `${pageHero(t, esc(c.title), c.lead)}
<section class="section tight">
<div class="wrap narrow">
<div class="mail-card reveal">
<span class="card-icon lg">${icon("mail", { size: 28 })}</span>
<div class="mail-main">
<p class="label">${esc(c.emailLabel)}</p>
<a class="mail-addr" href="${mailto()}" dir="ltr">${SITE.email}</a>
<p class="muted">${esc(c.reply)}</p>
</div>
<div class="mail-actions">
<a class="btn btn-primary" href="${mailto()}">${esc(t.common.emailUs)}</a>
<button type="button" class="btn btn-ghost" data-copy="${SITE.email}" data-copied="${esc(t.common.copied)}">${icon("copy", { size: 18 })}<span>${esc(t.common.copyEmail)}</span></button>
</div>
</div>
</div>
</section>
<section class="section tight">
<div class="wrap">
<div class="section-head reveal"><h2>${esc(c.topicsTitle)}</h2></div>
<ul class="grid-4" role="list">${c.topics
    .map((tp) => `<li><a class="card card-link reveal" href="${mailto(tp.subject)}"><span class="card-icon">${icon(tp.icon, { size: 22 })}</span><h3>${esc(tp.title)}</h3><p>${esc(tp.text)}</p><span class="card-more">${esc(t.common.emailUs)}${icon("arrow", { size: 16, cls: "mirror" })}</span></a></li>`)
    .join("")}</ul>
</div>
</section>
<section class="section tight">
<div class="wrap narrow stack">
<div class="callout danger reveal">${icon("phone", { size: 26 })}<div><h2 class="h3">${esc(c.emergencyTitle)}</h2><p>${esc(c.emergencyText)}</p></div></div>
<div class="callout reveal">${icon("flag", { size: 26 })}<div><h2 class="h3">${esc(c.appTitle)}</h2><p>${esc(c.appText)}</p></div></div>
</div>
</section>`;
  return layout(t, all, "contact", { title: t.nav.contact, description: c.lead }, body);
}

export function legalPage(t, all, key) {
  const d = t[key];
  const toc = `<nav class="toc" aria-label="${esc(t.common.onThisPage)}"><p class="label">${esc(t.common.onThisPage)}</p><ol role="list">${d.sections
    .map((s) => `<li><a href="#${s.id}">${esc(s.h)}</a></li>`)
    .join("")}</ol></nav>`;
  const body = `${pageHero(t, esc(d.title), d.lead, `<p class="updated">${esc(t.common.updated.replace("{date}", t.common.effectiveDate))}</p>`)}
<section class="section tight">
<div class="wrap legal">
<aside class="legal-aside">${toc}</aside>
<article class="prose legal-body">
${d.sections.map((s, i) => `<section id="${s.id}" class="legal-section"><h2><span class="sec-num">${i + 1}</span>${esc(s.h)}</h2>${blocks(t, s.body)}</section>`).join("")}
</article>
</div>
</section>`;
  return layout(t, all, key, { title: d.title, description: d.lead }, body);
}

export function deleteAccountPage(t, all) {
  const d = t.deleteAccount;
  const body = `${pageHero(t, esc(d.title), d.lead, `<p class="updated">${esc(t.common.updated.replace("{date}", t.common.effectiveDate))}</p>`)}
<section class="section tight">
<div class="wrap narrow stack">
<div class="card reveal">
<h2 class="h3">${esc(d.appTitle)}</h2>
<ol class="num-steps">${d.appSteps.map((s) => `<li>${s}</li>`).join("")}</ol>
<p class="muted">${d.appNote}</p>
</div>
<div class="card reveal">
<h2 class="h3">${esc(d.emailTitle)}</h2>
<p>${esc(d.emailText)}</p>
<a class="btn btn-primary" href="${mailto(d.emailSubject)}">${icon("mail", { size: 18 })}${esc(d.emailButton)}</a>
</div>
<div class="grid-2">
<div class="card reveal"><h2 class="h3">${esc(d.deletedTitle)}</h2><ul class="ticks">${d.deleted.map((x) => `<li>${icon("trash", { size: 18 })}<span>${esc(x)}</span></li>`).join("")}</ul></div>
<div class="card reveal"><h2 class="h3">${esc(d.keptTitle)}</h2><ul class="ticks muted-ticks">${d.kept.map((x) => `<li>${icon("history", { size: 18 })}<span>${esc(x)}</span></li>`).join("")}</ul></div>
</div>
</div>
</section>`;
  return layout(t, all, "deleteAccount", { title: d.title, description: d.lead }, body);
}

export function notFoundPage(t, all) {
  const n = t.notFound;
  const body = `${pageHero(t, esc(n.title), n.text, `<div class="cta-row center"><a class="btn btn-primary btn-lg" href="${href(t.lang, "home")}">${esc(n.cta)}</a></div>`)}`;
  return layout(t, all, "home", { title: n.title, description: n.text }, body).replace(
    /<link rel="canonical"[^>]*>/,
    '<meta name="robots" content="noindex">',
  );
}

export { ROUTES };
