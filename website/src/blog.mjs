// Blog articles: one file per article in src/content/blog/, each holding the
// English, French and Arabic versions. Photos come from Unsplash
// (scripts/unsplash.mjs writes src/content/blog/images.json).

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

const dir = fileURLToPath(new URL("./content/blog/", import.meta.url));
const imagesFile = `${dir}images.json`;

export const CATEGORIES = ["accident", "theft", "scam", "harassment", "dispute", "damage", "evidence", "safety"];

const files = readdirSync(dir)
  .filter((f) => f.endsWith(".mjs"))
  .sort();

export const POSTS = (await Promise.all(files.map((f) => import(pathToFileURL(`${dir}${f}`).href).then((m) => m.default))))
  .sort((a, b) => a.order - b.order);

export const IMAGES = existsSync(imagesFile) ? JSON.parse(readFileSync(imagesFile, "utf8")) : {};

export const postById = Object.fromEntries(POSTS.map((p) => [p.id, p]));

// Every text a reader goes through, for the reading time.
function words(c) {
  const all = [c.description, ...c.takeaways, ...c.body.flatMap((b) => (typeof b === "string" ? [b] : Object.values(b).flat())), ...c.faq.flatMap((f) => [f.q, f.a])];
  return all.join(" ").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
}

export const readMinutes = (post, lang) => Math.max(3, Math.round(words(post[lang]) / 200));

// The articles to suggest after this one: its own picks first, then the same
// category, then the newest.
export function related(post, n = 3) {
  const picks = [...(post.related ?? []).map((id) => postById[id]), ...POSTS.filter((p) => p.category === post.category), ...POSTS];
  return [...new Set(picks)].filter((p) => p && p !== post).slice(0, n);
}

// Unsplash photos are served from their CDN (their API terms require it),
// resized and cropped there.
// `jpg` is for social previews, whose crawlers don't all read AVIF or WebP.
export function photoUrl(img, w, h, jpg = false) {
  const sep = img.raw.includes("?") ? "&" : "?";
  return `${img.raw}${sep}w=${w}&h=${h}&fit=crop&crop=entropy&${jpg ? "fm=jpg" : "auto=format"}&q=70`;
}
