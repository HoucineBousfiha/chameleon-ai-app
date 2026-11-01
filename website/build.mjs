// Builds the static site into dist/: one HTML page per route and language,
// plus the public assets, sitemap, robots and headers for Cloudflare Pages.
// No dependencies: `node build.mjs`.

import { cpSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import ar from "./src/content/ar.mjs";
import en from "./src/content/en.mjs";
import explainer from "./src/content/explainer.mjs";
import fr from "./src/content/fr.mjs";
import { POSTS } from "./src/blog.mjs";
import {
  aboutPage,
  blogPage,
  contactPage,
  deleteAccountPage,
  faqPage,
  featuresPage,
  homePage,
  legalPage,
  notFoundPage,
  postPage,
  securityPage,
} from "./src/render.mjs";
import { LANGS, ROUTES, SITE, abs, href, postAbs, postHref } from "./src/site.mjs";

const root = dirname(fileURLToPath(import.meta.url));
const out = join(root, "dist");
const all = { en, fr, ar };
for (const l of Object.keys(all)) all[l].explainer = explainer[l];

// Every language must have the same shape as English (same keys, same
// list lengths), so no page silently falls back or loses a section.
function sameShape(a, b, path, errors) {
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) errors.push(`${path}: list length differs`);
    else a.forEach((v, i) => sameShape(v, b[i], `${path}[${i}]`, errors));
  } else if (a && typeof a === "object") {
    if (!b || typeof b !== "object") return errors.push(`${path}: missing`);
    for (const k of Object.keys(a)) {
      if (!(k in b)) errors.push(`${path}.${k}: missing`);
      else sameShape(a[k], b[k], `${path}.${k}`, errors);
    }
    for (const k of Object.keys(b)) if (!(k in a)) errors.push(`${path}.${k}: not in English`);
  } else if (typeof a !== typeof b) errors.push(`${path}: type differs`);
}
const errors = [];
for (const l of ["fr", "ar"]) sameShape(en, all[l], l, errors);
// Each article too: the same blocks in the same order in every language, so
// the table of contents and FAQ line up, and one slug per language.
const slugs = new Set();
for (const post of POSTS) {
  for (const l of ["fr", "ar"]) sameShape(post.en, post[l], `${post.id}.${l}`, errors);
  for (const l of LANGS) {
    const key = `${l}/${post[l]?.slug}`;
    if (!/^[a-z0-9-]+$/.test(post[l]?.slug ?? "")) errors.push(`${post.id}.${l}.slug: lowercase letters, digits and dashes only`);
    if (slugs.has(key)) errors.push(`${post.id}.${l}.slug: used twice`);
    slugs.add(key);
  }
}
if (errors.length) {
  console.error(`Translations don't match English:\n${errors.join("\n")}`);
  process.exit(1);
}

const pages = {
  home: homePage,
  features: featuresPage,
  security: securityPage,
  faq: faqPage,
  about: aboutPage,
  contact: contactPage,
  blog: blogPage,
  privacy: (t, a) => legalPage(t, a, "privacy"),
  terms: (t, a) => legalPage(t, a, "terms"),
  disclaimer: (t, a) => legalPage(t, a, "disclaimer"),
  deleteAccount: deleteAccountPage,
};

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(root, "public"), out, { recursive: true });

const write = (path, content) => {
  const file = join(out, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content);
};

let count = 0;
for (const lang of LANGS) {
  for (const [page, render] of Object.entries(pages)) {
    write(`${href(lang, page).slice(1)}index.html`, render(all[lang], all));
    count++;
  }
  for (const post of POSTS) {
    write(`${postHref(lang, post).slice(1)}index.html`, postPage(all[lang], all, post));
    count++;
  }
}

// Cloudflare Pages serves /404.html for unknown paths. One per language
// isn't possible there, so it's English with the language links.
write("404.html", notFoundPage(en, all));

const today = new Date().toISOString().slice(0, 10);
write(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${Object.keys(ROUTES)
  .flatMap((page) =>
    LANGS.map(
      (lang) => `<url><loc>${abs(lang, page)}</loc><lastmod>${today}</lastmod>${LANGS.map(
        (l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${abs(l, page)}"/>`,
      ).join("")}</url>`,
    ),
  )
  .join("\n")}
${POSTS.flatMap((post) =>
  LANGS.map(
    (lang) => `<url><loc>${postAbs(lang, post)}</loc><lastmod>${post.updated ?? post.date}</lastmod>${LANGS.map(
      (l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${postAbs(l, post)}"/>`,
    ).join("")}</url>`,
  ),
).join("\n")}
</urlset>
`,
);

write("robots.txt", `User-agent: *\nAllow: /\n\nSitemap: ${SITE.url}/sitemap.xml\n`);

write(
  "site.webmanifest",
  JSON.stringify(
    {
      name: "Chameleon AI: Incident Guide",
      short_name: "Chameleon AI",
      start_url: "/",
      display: "browser",
      background_color: "#EDF1F5",
      theme_color: "#0246F1",
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
        { src: "/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      ],
    },
    null,
    2,
  ),
);

// Security and caching headers (Cloudflare Pages `_headers` format).
write(
  "_headers",
  `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Content-Security-Policy: default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://images.unsplash.com; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'

/fonts/*
  Cache-Control: public, max-age=31536000, immutable

/brand/*
  Cache-Control: public, max-age=604800

/img/*
  Cache-Control: public, max-age=604800

/styles.css
  Cache-Control: public, max-age=31536000, immutable

/site.js
  Cache-Control: public, max-age=31536000, immutable

/vendor/*
  Cache-Control: public, max-age=31536000, immutable
`,
);

console.log(`Built ${count} pages (${POSTS.length} articles) (${LANGS.join(", ")}) + 404 into dist/ for ${SITE.url}`);
