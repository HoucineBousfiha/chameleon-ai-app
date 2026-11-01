// Picks an Unsplash photo for every blog article that doesn't have one yet,
// and saves it to src/content/blog/images.json (which the build reads).
//
//   UNSPLASH_ACCESS_KEY=… node scripts/unsplash.mjs            new articles only
//   node scripts/unsplash.mjs --refresh <id> [<id>…]           pick again
//
// The key is also read from the app's .env. Each article says what to search
// for in `image.query`; `image.pick` chooses another result (0 = first) and
// `image.id` pins one exact photo. Following the API guidelines, the photos
// are hotlinked (never copied) and each choice is reported to Unsplash's
// download endpoint. Demo apps get 50 requests an hour: the script saves after
// every article, so just run it again when it stops at the limit.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { POSTS } from "../src/blog.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = `${root}src/content/blog/images.json`;

function key() {
  if (process.env.UNSPLASH_ACCESS_KEY) return process.env.UNSPLASH_ACCESS_KEY;
  const env = `${root}../.env`;
  const m = existsSync(env) && readFileSync(env, "utf8").match(/^UNSPLASH_ACCESS_KEY=(.+)$/m);
  if (m) return m[1].trim();
  console.error("Set UNSPLASH_ACCESS_KEY (or add it to the app's .env).");
  process.exit(1);
}

const KEY = key();
const api = async (path) => {
  const res = await fetch(`https://api.unsplash.com${path}`, {
    headers: { Authorization: `Client-ID ${KEY}`, "Accept-Version": "v1" },
  });
  if (res.status === 403 && res.headers.get("x-ratelimit-remaining") === "0") {
    throw Object.assign(new Error("Rate limit reached"), { limit: true });
  }
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
  return res.json();
};

const args = process.argv.slice(2);
const refresh = args[0] === "--refresh" ? new Set(args.slice(1)) : null;
const images = existsSync(out) ? JSON.parse(readFileSync(out, "utf8")) : {};
const save = () => writeFileSync(out, `${JSON.stringify(images, null, 2)}\n`);

let done = 0;
for (const post of POSTS) {
  if (images[post.id] && !refresh?.has(post.id)) continue;
  if (refresh && !refresh.has(post.id)) continue;
  const { query, pick = 0, id } = post.image;
  try {
    let photo;
    if (id) photo = await api(`/photos/${id}`);
    else {
      const q = new URLSearchParams({ query, orientation: "landscape", content_filter: "high", per_page: "10" });
      const found = await api(`/search/photos?${q}`);
      photo = found.results[pick];
      if (!photo) {
        console.warn(`${post.id}: no result for “${query}”`);
        continue;
      }
    }
    // Required by the API guidelines when a photo is chosen for use.
    await api(new URL(photo.links.download_location).pathname + new URL(photo.links.download_location).search);
    images[post.id] = {
      id: photo.id,
      raw: photo.urls.raw,
      color: photo.color ?? "#C5D0E0",
      alt: photo.alt_description ?? "",
      page: photo.links.html,
      user: { name: photo.user.name, username: photo.user.username },
    };
    save();
    done++;
    console.log(`${post.id}: ${photo.links.html} by ${photo.user.name}`);
  } catch (e) {
    if (e.limit) {
      console.warn(`Stopped at the hourly rate limit after ${done} new photos. Run again in an hour.`);
      break;
    }
    throw e;
  }
}
console.log(`${done} photos picked; ${Object.keys(images).length}/${POSTS.length} articles have one.`);
