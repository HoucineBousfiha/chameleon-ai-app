# Chameleon AI website

The public website for the Chameleon AI app: home, features, privacy & security, FAQ, about, contact, and the legal pages (Privacy Policy, Terms of Use, Disclaimer, Delete your account). English, French and Arabic (RTL), light / dark / system theme.

It's a static site with no dependencies: `build.mjs` renders every page from the content files into `dist/`.

| Path | What it is |
| --- | --- |
| `src/content/{en,fr,ar}.mjs` | All the text. French and Arabic must have exactly the same keys as English; the build stops if they don't. |
| `src/render.mjs` | Page templates, header, footer, device mockups |
| `src/site.mjs` | Routes, site URL, contact email |
| `public/` | Styles, script, fonts (woff2 from the app's fonts), logo, onboarding animations (Lottie), icons |
| `src/content/blog/*.mjs` | Blog articles, one file per article with its English, French and Arabic versions and a slug per language. The build checks that the three versions have the same blocks, and that every `{post:id}` link points to an existing article. |
| `src/blog.mjs`, `scripts/unsplash.mjs`, `src/content/blog/images.json` | Article photos from Unsplash. `npm run images` picks a photo for each article without one (from its `image.query`), using `UNSPLASH_ACCESS_KEY` from the environment or the app’s `.env`. Following the API guidelines, photos are hotlinked from images.unsplash.com and credited under each article. The demo key allows 50 requests an hour (two per photo): run it again when it stops. `--refresh <id>` picks again; `image.id` pins one photo. Articles without a photo get a brand cover. |
| `public/explainer.js`, `src/content/explainer.mjs` | The app's "How it works" explainer (`src/components/demo/explainer`) ported to the web: same 8 chapters, timings and words. The logo geometry is read from the app's `src/components/brand/chameleon-mark.ts` at build time. |

## Commands

```bash
cd website
npm run build     # → dist/
npm run preview   # build, then serve on http://localhost:4321
npm run deploy    # build, then upload to Cloudflare Pages
```

Add `?theme=light` or `?theme=dark` to any URL to preview a theme without changing the saved one. On the home page, `?exc=3&ext=6000` freezes the explainer on chapter 3 at 6 s (for reviewing frames).

## Hosting on Cloudflare Pages

1. Sign in to Cloudflare with **chameleonai.contact@gmail.com**: `npx wrangler@4 login` (opens the browser).
2. First deploy creates the project: `npm run deploy` → `https://chameleonai.pages.dev` (if that name is taken, change `--project-name` in `package.json` and `name` in `wrangler.toml`).
3. Set the final address in the build, so canonical links, the sitemap and social previews use it: `SITE_URL=https://your-domain npm run deploy`.
4. Optional: a custom domain in Cloudflare → Workers & Pages → chameleonai → Custom domains.

Or connect the GitHub repo in the Cloudflare dashboard: root directory `website`, build command `node build.mjs`, output `dist`, environment variable `SITE_URL`.

## In the app

Once deployed, point the app at the legal pages: `EXPO_PUBLIC_TERMS_URL=<site>/terms/` and `EXPO_PUBLIC_PRIVACY_URL=<site>/privacy/` (French and Arabic: `/fr/…`, `/ar/…`). The store listings need the Privacy Policy URL, and Google Play the account deletion URL (`<site>/delete-account/`).
