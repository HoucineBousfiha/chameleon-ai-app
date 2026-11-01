// Site-wide settings, routes and URL helpers.

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

// One-colour SVG from the logo kit, drawn in the current text colour
// (Electric Blue in light mode, white in dark mode, per the guidelines).
function inlineSvg(file) {
  return readFileSync(`${root}public/brand/${file}`, "utf8")
    .replace(/<title[^>]*>.*?<\/title>/s, "")
    .replace(/ role="img"| aria-labelledby="t"/g, "")
    .replace(/ width="\d+" height="\d+"/, "")
    .replace("<svg ", '<svg aria-hidden="true" focusable="false" ')
    .replace(/fill="#0246F1"/g, 'fill="currentColor"');
}

// The logo's facets, read from the app so the explainer draws the real mark.
function markGeometry() {
  const src = readFileSync(`${root}../src/components/brand/chameleon-mark.ts`, "utf8");
  const n = (name) => Number(src.match(new RegExp(`${name} = ([\\d.]+)`))[1]);
  const eye = src.match(/MARK_EYE = \{ x: ([\d.]+), y: ([\d.]+) \}/);
  const facets = [...src.matchAll(/"(M[^"]+)"/g)].map((m) => m[1]);
  if (facets.length !== 6) throw new Error("Expected 6 logo facets");
  return { viewbox: n("MARK_VIEWBOX"), pupil: n("MARK_PUPIL_RADIUS"), eye: { x: Number(eye[1]), y: Number(eye[2]) }, facets };
}

export const SITE = {
  // Set SITE_URL when the site moves to its own domain.
  url: (process.env.SITE_URL ?? "https://chameleonai.pages.dev").replace(/\/$/, ""),
  email: "chameleonai.contact@gmail.com",
  // The developer's own profiles (About page).
  founder: {
    github: "https://github.com/HoucineBousfiha",
    linkedin: "https://www.linkedin.com/in/houcine-bousfiha",
    email: "bousfihahoucine9@gmail.com",
  },
  version: Date.now().toString(36),
  logoSvg: inlineSvg("chameleon-horizontal-blue.svg"),
  symbolSvg: inlineSvg("chameleon-symbol-blue.svg"),
  mark: markGeometry(),
};

export const LANGS = ["en", "fr", "ar"];

export const ROUTES = {
  home: "",
  features: "features/",
  security: "security/",
  faq: "faq/",
  about: "about/",
  contact: "contact/",
  blog: "blog/",
  privacy: "privacy/",
  terms: "terms/",
  disclaimer: "disclaimer/",
  deleteAccount: "delete-account/",
};

const prefix = (lang) => (lang === "en" ? "" : `${lang}/`);

export const href = (lang, page) => `/${prefix(lang)}${ROUTES[page]}`;
export const abs = (lang, page) => `${SITE.url}${href(lang, page)}`;

// Blog articles: each language has its own slug, under its blog.
export const postHref = (lang, post) => `${href(lang, "blog")}${post[lang].slug}/`;
export const postAbs = (lang, post) => `${SITE.url}${postHref(lang, post)}`;

// Unsplash asks for these on every link back to a photographer or to Unsplash.
export const UNSPLASH_UTM = "utm_source=chameleon_ai&utm_medium=referral";
