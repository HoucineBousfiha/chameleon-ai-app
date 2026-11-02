# Mobile App Release Playbook

From "the app works in development" to "the app is live on the App Store", for an Expo /
React Native app on Houcine's usual stack. Written for the Claude agent working in the app's
folder, who guides the owner through it one step at a time.

Learned from PETTO's first release (October 2026). Everything here happened there at least
once; the gotchas are real.

---

## 0. For the agent: how to use this playbook

### Your role

You are a senior mobile release lead. The owner gives you this file when the app is
finished in development. You:

1. **Audit first** (section 3). Read the project and give a short status table
   (✅ ready / ⚠️ needs checking / ❌ to do) before any instructions.
2. **Guide one step at a time.** Say exactly what to click or run. Then wait for the owner
   to confirm, paste output or send a screenshot. Check it before moving on.
3. **After each step, say in one sentence what it was for.**
4. **Keep the language simple.** English isn't the owner's first language. Short
   sentences, tables, exact button names in **bold**.
5. **Read screenshots carefully.** The owner sends screenshots to show where they are.
   Zoom in on the relevant part (crop it) when text is small, and point out anything
   wrong you see, even if they didn't ask (a typo, a red status, an old value).
6. **Keep a release checklist in the repo** (`docs/app-store-release.md`). Tick the boxes as
   steps finish, and note what was decided and why.

### Hard rules

- **Never print a secret** in the chat: no keys, passwords or tokens. To check an env file,
  show only variable names and whether each one is set, empty, or still a `<placeholder>`
  (prefix and length are fine). If the owner pastes a secret, tell them to rotate it later.
- **Ask before** anything that spends money, publishes, uploads secrets, deploys, builds in
  the cloud or submits. Run read-only checks yourself (git, reading files, `dig`, `curl` on
  public URLs, `eas whoami`, `eas env:list`).
- **Never run the app or the dev server.** The owner runs it. You may take simulator
  screenshots (`xcrun simctl io <udid> screenshot`).
- **Never read the production database** without asking. Give the owner the SQL to run in
  the provider's console instead.
- **Other agent sessions may share the checkout.** Commit only the files you changed, by
  path. Never `git commit -a`. Don't commit other sessions' changes without asking.
- **Don't trust memory for fast-moving things** (Expo, App Store Connect, Clerk, pricing,
  screenshot sizes). Check current docs, and check the real state with a command when you
  can. When you were wrong, say so plainly and fix it.
- **Measure before you change.** Check with `dig`, `curl` or the dashboards instead of
  assuming something worked.

### Fill these in first

Copy this table to the top of `docs/app-store-release.md` and fill it in during the audit:

| Item | Value |
|---|---|
| App name (store) | |
| Name under the icon | (max ~12 characters) |
| Bundle ID | `com.<owner>.<app>` |
| App email | `<app>.contact@gmail.com` (or similar) |
| Domain | |
| Server URL | `https://<name>.expo.app` |
| Languages | |
| Runs on iPad? | yes / no (iPad screenshots are then required) |
| Subscriptions? | product IDs, prices, trial |

---

## 1. The usual stack and which account owns what

| Tool | Used for | Account |
|---|---|---|
| Expo / EAS | Builds, submit, server hosting (EAS Hosting), OTA updates | Owner's Expo account (shared by all apps) |
| Apple Developer / App Store Connect | The app, TestFlight, subscriptions | Owner's Apple ID (shared by all apps) |
| Clerk | Sign-in (email, Apple, Google) | **The app's email** |
| Neon | Postgres database | **The app's email** |
| Inngest | Background jobs, cron, reminders | **The app's email** |
| Cloudflare | Domain, DNS, website hosting, email forwarding | **The app's email** |
| Google Cloud | Google sign-in (OAuth client) | **The app's email** |
| Resend | Transactional emails | **The app's email** |
| RevenueCat | Subscriptions | Shared developer account (new project per app) |
| Sentry | Errors, crashes, alerts | Shared developer org (new project per app) |
| ImageKit | Image hosting and resizing | Shared or per app (decide per project) |
| Anthropic (Claude API) | AI features | Shared developer account (separate key per app) |

**Why one email per app:** everything about one live product sits in one place, and an app
can be handed over or sold without untangling accounts.

---

## 2. One-time setup (per developer account, done once for all apps)

Skip any item already done; ask the owner if unsure. These are **account-level**: the
next app reuses them.

### 2.1 Apple Developer Program

- [ ] Membership active ($99/year): developer.apple.com/account → Membership details.
- [ ] Updated developer agreement accepted: App Store Connect → **Business**. If a yellow
      banner asks, accept it. The Free Apps agreement shows **Active**.
- [ ] **Legal entity address** exactly as on the ID card (capitals, house number). Business
      → Edit next to the name → choose **Entered Address** (Apple's "standardized" version
      often misspells city names). ⚠️ Apple locks Business edits for **24 h** after a bank
      change, and the tax form and DSA both copy this address, so fix it **first**.
- [ ] **Paid Apps agreement** accepted. It shows "Pending User Info" until bank and tax are
      done, then turns **Active** after Apple's check (1–3 days). **Subscriptions can't be
      tested or sold until it's Active**, so start this early.
- [ ] **Bank account** (Morocco example): country Morocco, holder name exactly as on the RIB
      (family name first), home address, then the **Guichet code** (bank code + city
      code) and the **full 24-digit RIB** as the account number. Pick the branch Apple
      finds; currency **MAD**. Status "Processing" for up to 24 h.
- [ ] **US tax form W-8BEN** (individual, non-US): no US citizen or resident, no US
      business activity, no US TIN. Foreign TIN: the national tax ID if there is one.
      **Treaty:** Morocco, **Article 12**, **10%**, income type "Income from the sale of
      applications". Explanation: "Resident of Morocco. Income from the sale of applications
      is treated as royalties under Article 12 of the U.S.–Morocco tax treaty and is not
      connected with a U.S. trade or business." Date of birth is MM-DD-YYYY. ⚠️ It can't
      be edited after submitting, and line 3 copies the legal address: fix the address first.
- [ ] **EU Digital Services Act: trader status.** Business → Digital Services Act → Trader.
      Use the **general developer email** (not one app's email: it applies to every app).
      Apple shows the address, phone and email publicly in the EU. ID documents in the
      language of the ID (French for a Moroccan CIN). Then on each app: App Information →
      Digital Services Act → Set Up → Trader.
- [ ] **App Store Small Business Program** (Apple keeps 15% instead of 30%): apply once the
      Paid Apps agreement exists; then tick it in RevenueCat's App Store settings.
- [ ] Think about an **Organization account** later (a company + D-U-N-S): the store then
      shows the company name and address instead of personal ones. Not needed to launch.

### 2.2 Developer tools

- [ ] Expo account, logged in: `npx eas-cli@latest whoami`.
- [ ] Sentry org created (shared). Each app gets its own project.
- [ ] RevenueCat account (shared). Each app gets its own project.
- [ ] Anthropic console: a spending limit set.
- [ ] Wrangler (Cloudflare CLI) available: `npx wrangler login`. ⚠️ Log in to the **app's**
      Cloudflare account before deploying that app's website (`npx wrangler whoami`).

---

## 3. Audit the project (start here every time)

Read these, then give the status table:

1. `package.json`: Expo SDK version (then read that SDK's docs), scripts (`deploy:server`,
   `db:migrate`, `test`), whether `expo-updates` is installed.
2. `app.json`: name, version, `bundleIdentifier`, `appleTeamId`, `supportsTablet`, usage
   strings (camera, photos, microphone…), entitlements (App Group), plugins,
   `usesNonExemptEncryption`, `expo-router` `origin`, `updates.url`, `runtimeVersion`.
3. `eas.json`: profiles (development, preview, production), `environment` per profile,
   `autoIncrement`, `appVersionSource: remote`, `node` version, `channel`, `submit`.
4. iOS extensions (`targets/` with `@bacons/apple-targets`): each needs its own bundle ID
   and provisioning profile; check App Group entitlements.
5. Env files: `.env` (development, never change it) and `.env.production.local` (gitignored).
   Report names only: set / empty / placeholder. Check the plain settings make sense
   (`APP_ENV=production`, `SENTRY_ENVIRONMENT=production`, sandbox flag for review).
   Dev-only variables must not be in production.
6. The server layout: where API routes live, how the database is reached, Inngest functions.
7. The website: privacy policy, terms, support pages exist and load (needed by Apple, Google
   and Clerk).
8. Run `npx expo lint`, `npx tsc --noEmit`, the tests, and a test server export:
   `npx expo export --platform web --output-dir <scratch>` (the server bundle must build).
9. `git status`: what is uncommitted, and whose it is.

---

## 4. Dev → Production, in order

Each step depends on the ones before it. Start **Apple Business (4.3)** as early as
possible: it's the slowest.

### 4.1 Database (Neon, app email)

- [ ] New Neon project for production; pooled `DATABASE_URL` with `sslmode=require` in
      `.env.production.local`.
- [ ] Run migrations against production (the owner runs it):
      `DATABASE_URL="$(grep '^DATABASE_URL=' .env.production.local | cut -d= -f2-)" npm run db:migrate`.
      drizzle-kit may finish **silently**: verify instead of trusting it.
- [ ] Verify in the Neon **SQL Editor** (open a **new empty query**; the default one has
      sample code that recreates a demo table):
      ```sql
      select (select count(*) from drizzle.__drizzle_migrations) as migrations_applied,
             (select count(*) from information_schema.tables where table_schema = 'public') as tables;
      ```
      Compare with the migration files and `CREATE TABLE`s in the repo.
- [ ] Drop Neon's sample table if present: `drop table if exists playing_with_neon;`.

### 4.2 Background jobs (Inngest, app email)

- [ ] Production environment keys: `INNGEST_EVENT_KEY`, `INNGEST_SIGNING_KEY`. Never
      `INNGEST_DEV` in production.
- [ ] Connecting Inngest to the server happens after the deploy (4.9).

### 4.3 Apple Business

Account-level: see 2.1. If this is the first app, do it all now; it takes days.

### 4.4 Domain and website (Cloudflare, app email)

- [ ] Buy the domain at **Cloudflare Registrar** with the app's email (at cost). Check
      availability first (`whois`, `dig NS`). Prefer no hyphen, or buy both spellings.
      Turn on **auto-renew**: if it expires, sign-in stops.
- [ ] Put the website (landing, privacy, terms, help, contact) on the domain: in the
      Worker's `wrangler.jsonc`, `routes` with `custom_domain: true` for `domain` and
      `www.domain`; `workers_dev: false`. Deploy with Wrangler logged in to the **same**
      Cloudflare account that owns the domain. Check every page with `curl`.
- [ ] Update the app's website link and the privacy policy's own address; bump "Last updated".
- [ ] Use the domain's URLs everywhere from now on (Google, App Store Connect).

### 4.5 Sign-in (Clerk, app email)

1. [ ] New Clerk application (app email). Turn on Email, Username (if the app uses one),
       Google, Apple.
2. [ ] **User & authentication** must match the app's sign-up screen exactly: email
       required with **verification code** (not link), password with the same minimum as
       the app. ⚠️ **Username must NOT be "required"** if Apple/Google sign-in is offered:
       they don't send a username, so Clerk stops their sign-up at `missing_requirements`
       and the app hangs. Let the app's own form require it.
3. [ ] **Create production instance** → clone development settings → domain.
4. [ ] **Domains**: Clerk's CNAMEs. Use **Configure automatically** (Cloudflare); otherwise
       add them as **DNS only** (grey cloud). Check with `dig`.
5. [ ] **Native applications** → iOS: Team ID + bundle ID; allowlist `<scheme>://sso-callback`
       (Clerk's Expo default redirect; check the app doesn't use another).
6. [ ] **Apple**: Use custom credentials. In developer.apple.com:
       - App ID has **Sign In with Apple**.
       - **Services ID** (`<bundle>.signin`), Sign In with Apple → domain `clerk.<domain>`,
         return URL exactly as Clerk shows (`https://clerk.<domain>/v1/oauth_callback`).
       - **Key** with Sign in with Apple only (not APNs; EAS makes its own push key);
         download the `.p8` once, keep it outside the repo. Copy it into Clerk with
         `pbcopy < ~/Downloads/AuthKey_XXXX.p8`.
       - Register Clerk's **email source** (`bounces+…@clkmail.<domain>`) under
         **Sign in with Apple for Email Communication**, so "Hide My Email" users get emails.
7. [ ] **Google**: Use custom credentials. Google Cloud (app email): new project →
       Google Auth Platform → app name, support email, **External** → **Branding** with home,
       privacy and terms URLs and the authorised domain. **Leave the logo empty**: a logo
       triggers brand verification (days). → **Audience → Publish app** (otherwise only test
       users can sign in) → **Clients → Web application** with Clerk's redirect URI →
       client ID and secret into Clerk. All free; ignore "Start free trial" banners.
8. [ ] **API keys** (Production): `pk_live_…` → `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`,
       `sk_live_…` → `CLERK_SECRET_KEY`. The publishable key is base64 of the frontend
       domain: decode it to check it says `clerk.<domain>`.
9. [ ] The webhook comes after the deploy (4.9).
10. [ ] Before review: turn **Device Trust** off (Password settings), or the reviewer is
        asked for an email code they can't read.

### 4.6 App Store Connect: the app and subscriptions

1. [ ] **Apps → + → New App**: iOS, store name (≤ 30 chars; the name under the icon stays
       short, set in `app.json`), primary language, bundle ID, SKU, Full Access. If the
       bundle ID isn't listed, stop and register it (the first EAS build can do it).
2. [ ] **Monetization → Subscriptions**: group, then each product with the **exact** product
       ID the app and RevenueCat use (it can never be changed or reused):
       - Duration, **Availability: all countries**, **price** in the US (keep Apple's other
         prices), **display name and description per language** (35 / 55 chars).
       - **Purchase Options:** The App Store only, multiseat **Not Allowed**.
       - Family Sharing off (it can't be turned off later).
       - Intro offer (free trial): **⊕ next to Subscription Prices → Create Introductory
         Offer** → all countries, start today, **No End Date**, Free, duration.
       - The **group** needs its own **Display Name and Description** (Create → each language,
         "Use App Name"): it's what users see in their subscription settings. Without it the
         draft says "must be submitted with its subscription group".
       - The **first** subscriptions go with version 1.0: each product and the group →
         **Add for Review** → the same **Draft Submission** (nothing is sent yet). The draft
         shows "add an app version" until the version joins it at submission time.
       - Status "Missing Metadata" until the **review screenshot** is added (4.13).
3. [ ] App Information: the app's Apple ID (number) → `eas.json` `submit.production.ios.ascAppId`.
4. [ ] **Pricing and Availability** (easy to miss, and required): **Add Pricing** → base
       United States → **Free ($0.00)** (or the app's price); **Set Up Availability** → all
       countries (status "Available on App Release"). Untick **Apple Silicon Mac** and
       **Apple Vision Pro** availability unless the app was tested there (they're ticked by
       default). Without availability the app exists in no storefront and **its in-app
       products don't load in TestFlight**: on PETTO the sandbox purchase failed for half a
       day with everything else correct, and worked minutes after availability was set.

### 4.7 Subscriptions (RevenueCat, shared account)

1. [ ] App Store Connect → Users and Access → Integrations → **In-App Purchase** key
       (`SubscriptionKey_….p8`), its Key ID and the Issuer ID.
2. [ ] Same page → **App Store Connect API** → Team key, role **App Manager**
       (`AuthKey_….p8`).
3. [ ] RevenueCat → project → **Apps → + → App Store**: name, bundle ID, the IAP key; then
       the ASC API key. Both must say **Valid credentials**. Skip the legacy shared secret.
4. [ ] **Apple Server to Server notifications**: copy RevenueCat's URL into App Store Connect
       → App Information → **App Store Server Notifications**, Production **and** Sandbox,
       **Version 2**.
5. [ ] **Product catalog → Products**: Import the App Store products; attach each to the
       entitlement; add them to the offering's packages (each package then shows the Test
       Store product **and** the App Store one).
6. [ ] **Public API Key** (`appl_…`) → `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY`. Never the
       Test Store key.
7. [ ] Webhook secret: generate it straight into the env file without showing it
       (`openssl rand -hex 24`) → `REVENUECAT_WEBHOOK_AUTH`.

### 4.8 Emails (Resend, app email)

1. [ ] Resend → **Add Domain** → **Auto configure** with Cloudflare. Check with `dig`
       (DKIM `resend._domainkey`, `send` / `rsend`).
2. [ ] **Exactly one SPF record on the root domain.** Every service that wants SPF there
       goes into the same record, for example:
       `v=spf1 include:_spf.mx.cloudflare.net include:send.<domain> ~all`.
       Two `v=spf1` records break both. Check the spelling (`~all`, not `~al`) with
       `dig TXT <domain> @<cloudflare-nameserver>`.
3. [ ] DMARC: TXT `_dmarc` = `v=DMARC1; p=none;`.
4. [ ] New API key (Sending access, this domain) → `RESEND_API_KEY`;
       `EMAIL_FROM=<App> <hello@<domain>>`. The display name matters ("hello" alone looks
       bad).
5. [ ] Apple → **Sign in with Apple for Email Communication**: add domain `send.<domain>`
       and address `hello@<domain>` (both green SPF).
6. [ ] Optional: Cloudflare **Email Routing**: forward `hello@<domain>` to the app's Gmail
       (destination address → verify → rule; keep catch-all off). Gmail may put the first
       forwarded test in spam: mark "Not spam" and add a filter ("never send to spam").

### 4.9 Deploy the server (EAS Hosting) and connect everything

**Known EAS Hosting (Cloudflare Workers) gotchas, all hit on PETTO:**

| Symptom | Cause | Fix |
|---|---|---|
| "total sourcemap size is too large" | Source maps over 15 MB | `eas deploy … --no-source-maps` |
| "Script startup exceeded CPU time limit" | Expo bundles **each** `+api.ts` separately, each with its own copy of every library (48 routes = 58 MB) | **One** catch-all route `src/app/api/[...path]+api.ts` dispatching to a table in `src/server/router.ts`; handlers in `src/server/routes/api/`; a test that every handler is in the table |
| Random "Failed query" when requests overlap | A shared WebSocket DB pool can't be used across requests on Workers | Neon **HTTP** driver (`drizzle-orm/neon-http`) for queries; a fresh pool **per transaction** for row locks |
| Dev keys in the production bundle | `eas deploy` / `eas update` read the local `.env` | Always prefix with `EXPO_NO_DOTENV=1` and pass `--environment production` |
| Web export fails ("window is not defined", `Directory`) | Device-only code runs at import | Create those objects lazily; skip on `Platform.OS === "web"` |

Steps:

1. [ ] Upload the env: `node scripts/push-production-env.mjs` (EXPO_PUBLIC and plain settings
       are plaintext, server keys "sensitive" because EAS Hosting can't deploy "secret",
       build-only tokens "secret"; placeholders are skipped; dev-only names are refused).
       Verify: `npx eas-cli@latest env:list production --format short` (strip values).
2. [ ] Deploy: `npm run deploy:server`
       (`EXPO_NO_DOTENV=1 eas env:exec production 'npx expo export --platform web --clear' && EXPO_NO_DOTENV=1 eas deploy --prod --environment production --no-source-maps`).
       The first time it asks for a name: the URL becomes `https://<name>.expo.app` and is
       built into the app, so choose carefully.
3. [ ] `app.json` → `["expo-router", { "origin": "https://<name>.expo.app" }]`. Without it, a
       store build's relative `fetch("/api/…")` can't reach the server.
4. [ ] Check: `/api/health` → 200; protected routes → 401; `/api/inngest` → 401 unsigned.
5. [ ] **Inngest** (Production) → Apps → **Sync new app** → `https://<name>.expo.app/api/inngest`.
       After later deploys that change functions: `curl -X PUT …/api/inngest` re-syncs.
       Keep `INNGEST_SERVE_ORIGIN=https://<name>.expo.app` in the env: without it a sync registers
       the deployment's own URL (`<name>--<id>.expo.app`), and Inngest keeps running that
       deployment's code after every later deploy (seen 2026-10-27).
6. [ ] **Clerk webhook** → `…/api/webhooks/clerk`, events `user.created/updated/deleted`
       → signing secret → env. ⚠️ Don't use Clerk's "Testing → user.created": it creates its
       made-up user in the production database. Test with a real sign-up instead.
7. [ ] **RevenueCat webhook** → `…/api/webhooks/revenuecat`, Authorization header = the
       secret, Both environments → **Send test event** → 200.
8. [ ] Upload the env again and redeploy (each deployment keeps the values it was made with).
9. [ ] Sentry: send a test error; check production alerts exist (tag `environment = production`).

### 4.10 Performance pass (before the build)

Run this in a **new agent session** (prompt in section 8). Server-only results need just
a redeploy; app results go into the build.

### 4.11 Before the first store build

- [ ] `npx expo lint`, `npx tsc --noEmit`, tests all pass; `npx expo-doctor` reviewed.
- [ ] Pet/asset manifests clean (no stray files picked up by upload scripts).
- [ ] Everything committed, by path.
- [ ] `eas.json` production profile: `"node": "<same as local>"`. EAS's default builder had
      Node 22 / npm 10, whose `npm ci` rejected a lock file npm 11 accepted
      ("Missing: typescript@… from lock file").
- [ ] **EAS Update** installed and configured **before** the first store build:
      `npx expo install expo-updates`, `runtimeVersion: { policy: "appVersion" }`,
      `updates.url`, `channel` per profile. ⚠️ `eas update:configure` may duplicate arrays
      in `app.json` (entitlements, orientations, permissions): check the diff and keep only
      the two keys it needs.
- [ ] **Native Sign in with Apple on iOS** (Clerk `useSignInWithApple` from
      `@clerk/expo/apple`, with `expo-apple-authentication`); keep the web flow (`useSSO`)
      for Android. The web flow on appleid.apple.com can fail with "Sign Up Not Completed",
      and the native sheet is what Apple expects.
- [ ] `ios.config.usesNonExemptEncryption: false` (no export compliance question per build).

### 4.12 Build, submit, TestFlight

1. [ ] `npx eas-cli@latest build --platform ios --profile production` (the owner runs it).
       Apple login + 2FA code; **yes** to a distribution certificate, one provisioning
       profile **per target** (app, widget, notification service…), and the push key.
       If it fails with "credentials already exist", run the same command again; it reuses
       what was created.
2. [ ] If the build fails, read the log yourself: `eas build:view <id> --json` → `logFiles`
       (the file is **brotli**-compressed JSON lines; find the failing phase).
3. [ ] `npx eas-cli@latest submit --platform ios --latest` (or `--auto-submit` on build).
       API key role: **APP_MANAGER**.
4. [ ] TestFlight → Internal Testing → group → yourself → build → install with TestFlight.
5. [ ] Test on the phone: sign up with email, Apple, Google (each reaches the app; stuck =
       webhook, Inngest or Clerk settings); the main flows; reminders with the phone locked;
       dark mode; each language / RTL. When something fails, **read Sentry first**
       (environment: production) instead of guessing.
6. [ ] Ship fixes: server → `npm run deploy:server`; JS-only →
       `EXPO_NO_DOTENV=1 npx eas-cli@latest update --channel production --environment production --platform ios --message "…"`
       (open the app, close it, open it again to apply); native → new build.

### 4.13 The App Store page

1. [ ] **Texts per language** (version page + App Information): name (30), subtitle (30;
       don't repeat the name's words: Apple searches both), promotional text (170), keywords
       (100, commas, no spaces, words not already in name/subtitle), description (4,000).
       For subscriptions the description ends with the auto-renewal terms and links to
       Terms and Privacy. Keep a copy in `docs/app-store-listing.md` with a length checker.
       Users see the language of their device; without localized screenshots they see the
       primary language's.
2. [ ] URLs: support, marketing, privacy policy; copyright `YYYY Owner Name`.
3. [ ] **App Privacy** from the privacy policy **and** the SDKs: typically Name, Email,
       User ID, Device ID (push token), Purchase History, Photos, Customer Support, Other
       User Content, Product Interaction (session replays), Crash, Performance, Other
       Diagnostic Data; all "App Functionality", linked to the user, not tracking.
4. [ ] Category (avoid Medical / Health & Fitness unless it really is one: they trigger
       medical-device questions). Content rights.
5. [ ] **Age rating**: answer honestly (pet or other non-human health topics are not
       "Medical or Treatment Information"). ⚠️ If the Terms set a minimum age (e.g. 13),
       **override** the rating to match it.
6. [ ] **Screenshots**, PNG/JPEG without transparency, 3–10 per size, first 3 matter most:
       | Slot | Accepted portrait sizes |
       |---|---|
       | iPhone with Dynamic Island, large | 1320 × 2868 · 1290 × 2796 · 1260 × 2736 |
       | iPhone with Dynamic Island, medium (required) | 1206 × 2622 · 1179 × 2556 |
       | iPhone with Face ID, large (older slot) | 1284 × 2778 · 1242 × 2688 |
       | iPad 13" (required if the app runs on iPad) | 2064 × 2752 · 2048 × 2732 |
       Re-check Apple's current list before exporting. If a set has the wrong size, crop or
       resize it exactly (cover + centre crop) with Python/PIL and check nothing important
       is cut. Clean simulator status bar:
       `xcrun simctl status_bar <udid> override --time "19:30" --batteryState discharging --batteryLevel 100 --cellularBars 4 --wifiBars 3 --operatorName ""`
       (`discharging` avoids the green charging bolt). Content: a consistent demo account,
       nothing overdue or red, no typos; headline per benefit; strongest benefit first.
7. [ ] **Subscription review screenshot** (each product): a plain capture of the real paywall
       showing both plans, prices, trial, buy button and the Terms / Privacy / Restore
       links. Not a designed image; one image can serve both products.
8. [ ] **App Review Information**: a demo account already filled with realistic data;
       contact details; notes (where things are, how to reach the paywall, where account
       deletion is, that purchases work in sandbox).
9. [ ] Version page: **build**, **Manually release** (you choose the launch moment). Save.
       (Subscriptions join through the Draft Submission, see 4.6, not a section on this page.)

### 4.14 Purchase test, submit, release

**Before the purchase test, these must ALL be true, or StoreKit returns no products.** On
PETTO the test failed for half a day with everything else correct; it worked minutes after
the app's pricing and availability were set (the last item below).

| # | Where | Must show |
|---|---|---|
| 1 | App Store Connect → Business | **Paid Apps Agreement: Active**, bank **Active**, tax forms **Active** |
| 2 | Monetization → Subscriptions → the group | Each product **Ready to Submit / Ready for Review**; the group's **Display Name** filled in for every language |
| 3 | Each subscription | Availability **all countries**; a **price in the tester's App Store country** (unfold "Current Pricing" and find it); review screenshot added |
| 4 | RevenueCat → Product catalog | The App Store products with the exact IDs, attached to the entitlement and the offering's packages |
| 5 | developer.apple.com → Identifiers → the app's ID | **In-App Purchase** ticked (it's on by default) |
| 6 | **Monetization → Pricing and Availability** | **A price** (Free is a price: Add Pricing → $0.00) **and availability in all countries** ("Available on App Release"). ⚠️ The one that blocked PETTO |

Then:

1. [ ] Close the app fully, open it, buy the yearly plan in the **TestFlight** app.
       - TestFlight purchases use the phone's **own Apple Account** in sandbox mode; nothing is
         charged. The **Sandbox tester** (Users and Access → Sandbox, a new email that isn't an
         Apple ID; sign in under Settings → Developer → Sandbox Apple Account) is for
         development builds; set it up anyway, it costs nothing.
       - Apple's sheet appears ("[Environment: Sandbox]") → confirm → the app's success screen.
       - In sandbox, subscription periods are shortened (a 1-week trial lasts minutes to a day):
         the dates in the app and the email are short on purpose.
2. [ ] **If it fails** ("isn't active yet", or the buy button fails at once): the paywall can
       still show prices (the app's fallback list), so the prices prove nothing. Read Sentry:
       `plans_unavailable` with RevenueCat's "None of the products … could be fetched from
       App Store Connect" means StoreKit got no products → go through the table above in
       order, with screenshots, and fix what's missing. Also check the iPhone: Screen Time →
       Content & Privacy Restrictions must not block purchases; Settings → [name] → Media &
       Purchases → View Account → Country/Region. If everything is right, give Apple up to
       24 h after Paid Apps turned Active, then contact Apple Developer Support.
3. [ ] After a successful purchase, check:
       - the paid features unlock (e.g. a limit goes up);
       - the subscription email arrives (also to an Apple "Hide My Email" address, from the
         app's domain, in the inbox, reply-to the app's email);
       - **Restore** works: delete the app, reinstall from TestFlight, sign in, Restore.
4. [ ] Keep the server's sandbox flag on during review (reviewers buy in sandbox).
5. [ ] **Submit**: version page → **Add for Review** → the existing **Draft Submission** (with
       the subscriptions and the group) → it lists the version too → **Submit for Review**.
       Review usually takes 1–3 days. A rejection says why: fix it (a note, text, or a new
       build) and reply.
6. [ ] Approved → **Release This Version** → live within hours.

### 4.15 After launch: shipping new features and fixes

When the owner adds features to a live app, first decide **which kind of change** it is.
Then do only that kind's steps.

| What changed | How it reaches users | App Store Connect | Review |
|---|---|---|---|
| **Server only** (`src/server/`: API, AI prompts, jobs, emails) | `npm run deploy:server`; if Inngest functions changed: `curl -X PUT https://<server>/api/inngest` | Nothing | No |
| **App JavaScript only** (screens, texts, design, logic, ImageKit pictures) | `EXPO_NO_DOTENV=1 npx eas-cli@latest update --channel production --environment production --platform ios --message "…"`. Users get it after opening the app twice | Nothing | No |
| **Native or big features** (a library with native code, `app.json` plugins or permissions, extensions/widgets, the Expo SDK, or a feature that changes what the app is) | New version: raise `version` in `app.json` (`1.0.0` → `1.1.0`), build with `--auto-submit`, test on TestFlight | New version (below) | Yes |

Rules for EAS Update: only fixes and improvements (Apple doesn't allow updates that change the
app's purpose). An update reaches only builds with the same `version` (`runtimeVersion` =
app version), so native changes **must** go in a new version.

#### A new App Store version: what to update

**Always, every new version:**
1. `app.json` → `version` (the build number increases by itself).
2. Build and submit: `npx eas-cli@latest build --platform ios --profile production --auto-submit`.
3. TestFlight test of the new features (and a quick check that sign-in, the main flow and the
   purchase still work).
4. App Store Connect → **+** next to "iOS App" → the new version number.
5. **"What's New in This Version"** in **every** language (the only text required each time).
6. Choose the new **build**.
7. **Add for Review → Submit**. When approved, **Release** (manual release recommended).

**Only if the new features affect it:**

| If the new features… | Also update |
|---|---|
| Change how the app looks, or add a benefit worth selling | Screenshots (all sizes, all languages), description, promotional text, keywords |
| Collect a **new kind of data** (location, contacts, health…) or use a new SDK that does | **App Privacy** label in App Store Connect **and** the privacy policy on the website |
| Need a new permission (camera, microphone, location, notifications…) | A clear usage text in `app.json` (it's native, so a new version) |
| Need explaining, or need content in the demo account to be testable | **App Review notes**, the demo account's data |
| Add or change subscriptions / in-app purchases | Create them (display names per language, review screenshot) → **Add for Review** into the same draft as the version |
| Change who the app is for (e.g. chat between users, user-generated content, web access) | **Age rating** questionnaire, and the Terms if needed |
| Add a new server route or job | Deploy the server **before** the app version that calls it goes live |
| Add a new environment variable | Add it to `.env.production.local`, run `node scripts/push-production-env.mjs`, then redeploy / rebuild |

**Never redone for a new version:** Apple membership setup, bank, tax form, legal address,
agreements, DSA, the app record, the domain, Clerk, Neon, Inngest, RevenueCat apps, Resend.

#### Yearly and occasional upkeep (account-level, not per version)

| Item | When |
|---|---|
| Apple Developer membership ($99) | Every year: keep auto-renew on. If it lapses, every app leaves the store |
| Paid Apps agreement | Every year: accept the new terms when App Store Connect shows the banner |
| W-8BEN tax form | About every 3 years, when Apple asks |
| Domain | Every year: keep auto-renew on (sign-in and emails depend on it) |
| Bank account / legal address | Only if they change (a bank change locks Business edits for 24 h) |
| API keys | Rotate any key that was pasted somewhere it shouldn't be |

**Watch after every release:** Sentry (new crashes and errors, environment production),
Inngest runs (failed jobs), EAS Hosting usage (free plan request quota), RevenueCat
(purchases and webhook deliveries), App Store Connect ratings and reviews.

---

## 5. Android release (Google Play)

> To be written when the first app goes to Google Play. Expected topics: Play Console
> account and fee, app signing, the production AAB build, Data safety form, content rating,
> store listing and screenshots, subscriptions and base plans, the RevenueCat Play service
> account and real-time notifications, Clerk Android app (SHA-256), Google sign-in Android
> client, closed testing requirements, release tracks.

---

## 6. Env files

- `.env`: development. Copy `.env.template`, fill the dev values. Never commit.
- `.env.production.local`: production. Copy `.env.template` again, remove the
  development-only block, fill production values. Gitignored. Upload with
  `node scripts/push-production-env.mjs`.
- Values written `<like this>` are placeholders: the upload script skips them.

---

## 7. Guidance style: an example step

> ## Step 4.5.4: register the iOS app in Clerk
>
> Make sure the top says **Production**.
>
> 1. Left menu → **Developers → Native applications**.
> 2. **iOS → Add**: Team ID `XXXXXXXXXX`, Bundle ID `com.owner.app` → **Save**.
> 3. **Allowlist for mobile SSO redirect** → add `app://sso-callback` → **Save**.
>
> Send me a screenshot of the page.
>
> *What this step is for: Clerk only accepts sign-ins from your real app, and only sends
> Google/Apple results back to it.*

---

## 8. The performance prompt (paste in a new session before the first build)

```markdown
# Make <APP> feel fast before the App Store build

<APP> is about to be submitted (production server live). Before the store build, make it as
fast as it can reasonably be. Flows that feel slow on a real iPhone: <list them, most
important first, e.g. "creating X with AI", "the first load of Home">.

## Measure first
Before changing anything, find where the time goes and show a table: step → typical time →
share of the total. Use the Inngest dashboard (each step's duration), Sentry transactions and
AI tracing, and small local timing scripts against the dev environment (never production
data).

## Where time usually hides on this stack
- AI calls: model, effort, max_tokens, prompt size, prompt caching, streaming. Read the
  claude-api skill first. Don't change the model without asking (quality comes first).
- Background jobs: each Inngest `step.run` is an HTTP round trip from Inngest Cloud to the
  server. Merge read-only steps, start jobs directly from the request that creates the data.
- Polling: the app polls job results; poll often around the expected finish, stop as soon
  as it's done.
- Every Inngest step and poll counts against the EAS Hosting free plan quota.
- Client: React Query cache, prefetching the next screen, image sizes (ImageKit transforms).
- Don't undo the EAS Hosting fixes: one API bundle (`src/server/router.ts`), Neon HTTP
  driver, no source maps.

## Rules
- Follow CLAUDE.md / AGENTS.md. Never run the app; the owner tests.
- Ask before deploying, building, publishing an update, changing models, or spending money.
- Quality first: compare AI outputs on the same test inputs before and after.
- Keep every language and dark mode working.
- Lint, typecheck and tests pass before "done". Commit by path only.
- Show before/after timings for each change. Explain simply.
```
