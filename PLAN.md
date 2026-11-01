# Chameleon AI: Incident Guide — v1 Plan

> *Capture the moment. We'll guide you.*
>
> How to use this file: we work through the checklist one task at a time. A task is ticked `[x]` only after you confirm it's done. We don't move to the next task without asking.
>
> Status marks: `[x]` done and confirmed on a device · `[ ] 🔎` built, lint + typecheck clean, waiting for a device check · `[ ]` not started.
>
> **No demo content. A screen, row or button ships only when its frontend and backend both work. No placeholder data, previews, fake states or "coming soon" entries: a feature that depends on something unbuilt waits for that dependency.

**Stack:** Expo SDK 58 (RN 0.88, React 19.3, Expo Router) · npm · Clerk · Neon (Postgres) · Sentry · Inngest · ImageKit · Gemini (paid tier) · OpenAI (web search: emergency numbers) · Gemini Google Search grounding (live official sources for guidance) · OpenStreetMap / Google Places (nearby help) · RevenueCat (Test Store) · Resend · CodeRabbit

**Where we are (2026-11-01, later):** Since the update below: photos and videos from the device's gallery (Phase 5, `drizzle/0018`, evidence origin and the file's own date), a fast screening of the evidence before each analysis (Phase 8: memes or black frames are left out, "This doesn't look like an incident" stops a run without charging it), email + password sign-in and Change / Set password (Phase 3), Legal pages and Contact in Settings, the app version in Settings and Profile, Darija offered only in Morocco (Phase 1), Terms and Privacy updated for plans and credits (website), the project README, and App Store screenshots (English, `marketing/app-store`). 253 unit tests pass (53 suites). New native build needed (`expo-image-picker`, and `videoCreationDate` in `modules/video-compress`).

**Phase 16 work (2026-11-01, latest):** built and checked in code (lint, typecheck, 264 unit tests in 57 suites), waiting for a device check: gallery imports no longer get the device's location, "When it happened" on Add details (device DB v8, `drizzle/0019`), a crash screen for every screen, "Update the app" for builds older than `MIN_APP_VERSION`, a daily AI ceiling per account (150 credits in 24 h), suggested answers and voice answers for the report's questions (`expo-speech-recognition`), Siri / App Shortcuts for Record (iOS), a daily retention sweep, and Morocco's numbers checked against an official source (150 replaced by SAMU 141). New iOS / Android build needed (`expo-speech-recognition`, the App Shortcuts plugin).

**Before that (2026-11-01):** Phases 0–11, 13 and 14 (with 14b in-app reporting, 14c professional touches and 14d the public website) are built and merged into `main`. Since the last update: the notification inbox (Settings → Notifications, unread badge on the Settings tab, `drizzle/0017`) and skeletons for the emergency numbers while a new country's numbers load (Phase 4c: see the flag there). 233 unit tests pass (49 suites). Before that: monetization (Phase 11): RevenueCat weekly/yearly plans with AI credits, one free analysis per account and per email address, credit packs, a server-side credit ledger, our own paywall (redesigned: the chameleon resting on the curved edge, one plan card with a Yearly | Weekly switch), Plan & credits in Settings and Profile, and purchase emails (receipts and notices, in the person's language). The Test Store is set up (`npm run revenuecat:setup`), migrations up to `0016` are on the dev database, and a first Test Store purchase went through end to end on the iPhone simulator (purchase → webhook → server sync → active Weekly plan). A new iOS/Android build is needed for the RevenueCat SDK (`react-native-purchases` 10.16.0, pinned). 220 unit tests pass; lint and typecheck are clean. Not started: Siri shortcut, Locked Camera Capture, Universal Links (need a real domain), and Phase 16 (what the MVP still needs before production). Most features are 🔎: built and tested in code, waiting for a check on a device (iPhone and Android). Android has not had a device pass yet.

---

## Implementation checklist

### Phase 0 — Foundations & setup
- [x] Add `.env` to `.gitignore`
- [x] Create `.env.example` (variable names only), rename `GEMENI_API_KEY` → `GEMINI_API_KEY`
- [ ] Split env vars into client-safe (`EXPO_PUBLIC_*`) and server-only, with a typed, validated env module — server side done (`src/server/env.ts`: names the missing variable, checks key prefixes like `sk_` / `whsec_` / `sk-`, never prints values); app side to do
- [ ] Clean template leftovers (README done: the project README replaced the `create-expo-app` text): `package.json` still has a `reset-project` script pointing to a file that no longer exists; `.env.example` lists `BILLING_PROVIDER` and `ENABLE_MOCK_PURCHASES`, which no code reads; Gradle caches of the local modules are committed (`modules/*/android/.gradle/`, 24 files that change at every Android build): untrack them and add `.gradle/` to `.gitignore`. App name, icons and Bloom splash are done; brand colours are Electric Blue (logo kit), not forest green
- [x] Folder structure: `src/app` (routes + API routes only), `src/components`, `src/lib` (app code; device database in `src/lib/db`), `src/server` (server only; Neon schema in `src/server/db`), `src/i18n`, `src/theme`; local native modules in `modules/`, the iOS widget extension in `targets/`, the website in `website/`, scripts in `scripts/`
- [x] Theme tokens (colors, typography, spacing) + base UI components — brand palette with light/dark tokens, Plus Jakarta Sans + IBM Plex Sans Arabic, AppText, PrimaryButton, icons, ScreenHeader, SlideToConfirm, SettingsRow/Section, SortableList (drag to reorder)
- [x] Lint + typecheck scripts pass (`npx expo lint`, `npx tsc --noEmit`, `npm run typecheck`)
- [x] Create GitHub repo and push (`HoucineBousfiha/chameleon-ai-app`, PR flow per feature branch)
- [ ] Install CodeRabbit on the repo
- [x] First dev build (`npx expo run:ios` / `run:android`) running on device/simulator
- [ ] **Spike:** confirm Gemini accepts a signed ImageKit URL for video/audio (size and format limits). If it doesn't, confirm a direct client → Gemini Files API resumable upload works.
- [ ] **Spike:** confirm ImageKit private files + signed URLs work for video/audio, and originals are stored untransformed

### Phase 1 — i18n & RTL
- [x] expo-localization + i18next setup with EN / FR / MSA / Darija (Arabic script)
- [x] RTL support: switches live (Expo Router `LocaleProvider` + root `direction`), no reload; `I18nManager.forceRTL` for the next cold start
- [x] Language picker (first launch + settings), persisted
- [x] Brand name and slogan in all 4 languages (Latin wordmark kept in Arabic and Darija)
- [ ] 🔎 Darija offered only in Morocco: both language pickers list English, French and MSA everywhere and Darija only when the country in Settings → Region is Morocco (detected or picked by hand); the language in use always stays listed, so nobody loses theirs abroad (`availableLanguages`, `useLanguageOptions`)

### Phase 2 — Database (Neon)
- [x] Drizzle ORM + Neon serverless driver setup, migrations in repo (`drizzle/`, `npm run db:generate` / `db:migrate` / `db:studio`)
- [ ] Schema: `users`, `emergency_numbers`, `install_regions` ✅ (applied to Neon) · 🔎 `incidents`, `evidence_items`, `analyses`, `reports` (`0002`), `report_emails` (`0003`), guidance tables (`0004`), encrypted evidence (`0005`) — all applied to the dev database; follow-up questions live in the report, answers beside it (`reports.answers`), so no `follow_up_questions` table
- [ ] 🔎 Schema, later migrations (all applied to the dev database): `evidence_access_log` (`0006`), `push_tokens` (`0007`), `users.ready_emails` (`0008`), `users.disclaimer_version` / `disclaimer_accepted_at` (`0009`), `rate_limits` (`0010`), `guidance_sources` dropped (`0011`), billing tables (`0012`), ledger SQL functions (`0013`), `trial_redemptions` (`0014`, `0015`), `billing_accounts.language` (`0016`), `notifications` (`0017`, the inbox), `evidence_items.origin` (`0018`: camera / library / library_undated; to apply to the dev database). The planned `usage_periods` / `entitlements` tables were replaced by the billing tables of Phase 11. (no `procedures` or legal-source tables: official information is researched live for every plan, Phase 9b)
- [x] Run migrations on Neon (`0000` users, `0001` emergency numbers + install regions); run `npm run db:migrate` on any new database/branch
- [ ] ~~Seed script for KB procedures~~ — dropped: guidance uses official sources checked against their pages (Phase 9b), never seeded or unverified content

### Phase 3 — Auth (Clerk)
- [x] Clerk Expo SDK: Email (OTP at first, now email + password, below) + Google + Apple sign-in screen (design/auth-screen-ui.png); Apple first on iOS, Google first on Android, email last; Google/Apple through browser SSO
- [ ] 🔎 Email sign-in is now email + password, one flow for new and existing accounts: a new address gets a 6-digit code, then a password typed twice; a known address with a password signs in with it ("Forgot password?" sends a code, then a new password, and signs other devices out); a known address without one (made with a code, Apple or Google) goes through the same code + new password steps. Minimum length checked in the app (`src/lib/auth/password.ts`, must match Clerk Dashboard → Password)
- [ ] 🔎 Profile → Change password (or Set a password for Apple / Google / code accounts): a 6-digit email code re-verifies the session (Clerk reverification), then the new password twice; other devices are signed out once it's saved
- [x] Secure token cache; sign-out (Settings → Account); session restore
- [ ] 🔎 Server helper: verify Clerk session token (`src/server/auth.ts`), used by `/api/incidents/analysis`
- [x] Clerk webhook (`user.created` / `user.updated` / `user.deleted`) → Inngest → `users` table in Neon (svix-signed, deduplicated by svix-id, out-of-order safe); local tunnel: ngrok. Misconfigured keys fail loudly (500, Clerk retries) instead of silently rejecting
- [ ] 🔎 "Record first, sign in to analyze" gate: Analyze with AI → sign-in → request sent automatically (no second tap)

### Phase 4 — App shell & first launch
- [x] First launch: Bloom splash → language pick → 2-screen intro → disclaimer sheet (slide to confirm) → Home
- [x] Home: big **Record Incident** button + recent incidents from the device database; native tabs Home · Incidents · Settings
- [x] Permanent **emergency strip** (19 / 177 / 15 / 141 in Morocco, tap to call) on Home and Record; follows the country and the person's own list (Phase 4c)
- [ ] 🔎 Settings screen: Preferences (language, appearance light/dark/system, region with the country picker) · Emergency numbers · Privacy & security (Evidence protection, Download my data) · Notifications (push status, report emails) · Uploads (Wi-Fi-only video) · Help (How it works, Help & FAQ, Report a problem, Rate, Contact us) · Legal (Terms of Use, Privacy Policy, Disclaimer: the website's pages in the app's language, Darija reads the Arabic ones, in the in-app browser; hidden without `EXPO_PUBLIC_WEBSITE_URL`) · Plan & credits · Account (sign in / profile, sign out) · app version (also on Profile); a Developer section in development builds only
- [x] Profile screen: avatar (Home header, top end), name, email, member since, region (read-only); sign out; delete account (bottom sheet + slide to delete). A failed deletion shows an error toast instead of closing silently
- [x] Feedback toasts (AGENTS.md rule 6): `showToast(message, tone)` pill just above the tab bar; success / error / info; decisions stay dialogs or sheets

### Phase 4c — Region detection & emergency numbers by country
> V1 targets Morocco, but the emergency strip follows the phone's country. Nothing is asked of the person and nothing ever loads: the strip is read synchronously, detection runs in the background.
- [x] Detect the country silently: last-known GPS country (only if location access was already granted, never asked for this) → time zone (IANA → country, generated table) → IP country (EAS/Cloudflare/Vercel/CloudFront header) → locale region. Coordinates never leave the phone; only country codes
- [x] `/api/region`: resolves the country, answers with its numbers in one database read; records each install's country (`install_regions`, via Inngest)
- [x] Reviewed numbers (Morocco: 19 / 177 / 15 / 141) are used as-is, offline, and never replaced by a search
- [x] Other countries: researched once per country by Inngest with OpenAI web search (`gpt-5-mini`): two independent searches, only numbers both agree on are kept, digits only, cited sources required; cached in Neon (`emergency_numbers`), refreshed every 90 days, failed research retried after a day. 112 is shown until then
- [x] Strip shows 1–4 buttons (one per distinct number, e.g. 911 alone, 119 "Ambulance & fire") with the country's flag; disclaimer names the local number (confirmed: 🇺🇸 911 on the simulator)
- [x] Region shown read-only in Settings and Profile: flag + country name (EN/FR/AR names shipped with the app) + "Based on your location / time zone / connection / region setting"
- [x] Western Sahara time zone (`Africa/El_Aaiun`, IANA "EH") is treated as Morocco: Moroccan networks and numbers
- [x] Settings → Emergency numbers: the person's own list per country, on the phone only. Add / edit / delete services (translated label) and personal contacts (own name, e.g. "Mom"); drag ≡ to reorder (screen readers: move up/down actions); the first 4 are the strip; "Restore defaults" (confirm dialog). Max 12 numbers, the last one can't be deleted. Toasts: added / updated / deleted / restored. Inngest events per change, without contacts' names or numbers
- [x] Add / edit a number in a bottom sheet; the number placeholder follows the region (service: the country's main number, e.g. 19 / 911; contact: a real-format mobile number with the calling code, e.g. +212 6 50 12 34 56, via `libphonenumber-js`)
- [x] Personal contacts from the phone's contacts (`expo-contacts`, needs a rebuild): system picker, iOS needs no permission, Android asks for read-only contacts (`WRITE_CONTACTS` blocked); only the picked contact is kept, on the phone; several numbers → choose one
- [ ] 🔎 Pick the country by hand when detection is wrong: Settings → Region → Country opens a searchable list with "Automatic · 🇲🇦 Morocco" (what detection would pick) first. The choice (`manual`, on the device) wins over every signal, is sent with the region hints (`/api/region`, new incidents: counts as a known place for the AI), switches the numbers at once and asks the server for that country's numbers; footer "Chosen by you." Profile stays read-only
- [ ] 🔎 Skeletons while a country's numbers load (`EmergencyInfo.loading`): in a country with no reviewed or cached numbers and no own list, the strip and Settings → Emergency numbers show skeletons while the server is asked, for 60 s at most, then the fallback (112). **Flag:** this goes against "nothing ever loads" above. During those 60 s the strip has no button to call, though `entries` already holds 112. To fix in Phase 16: keep the fallback numbers tappable while loading, or show the skeleton only beside them
- [ ] 🔎 Morocco's reviewed list checked against an official source: the French embassy in Morocco (ma.diplomatie.gouv.fr/fr/urgence) gives police 19 (or 112), gendarmerie 177, Protection civile (fire and ambulance) 15, SAMU 141. 150 (fire in older lists) has no official source and is gone: 15 is one "Ambulance & fire" button, 141 a new "Medical (SAMU)" label (`medical`, reviewed lists only; the web research for other countries can't return it). People who edited their own list keep it. Still worth a Moroccan source (DGSN, Protection civile) when one is online

### Phase 4b — First launch: follow-ups
> From the first-launch review. Decided: the logo stays the Latin "Chameleon AI" wordmark in Arabic and Darija too (no Arabic wordmark for v1).
- [x] Inngest event per onboarding action: started, step viewed, language confirmed, disclaimer accepted, completed (anonymous install ID, offline queue)
- [ ] ~~Emergency access during onboarding~~ — dropped by decision: the first launch is for exploring the app; the emergency numbers are on Home, the camera and the shortcuts
- [ ] 🔎 Record from a shortcut before onboarding is finished: the camera opens (it's outside the launch guards); before the first capture is saved the disclaimer sheet appears. Accepting saves it, finishes onboarding (in the language on screen) and opens the incident; "Don't save" discards the capture and its temporary file
- [ ] 🔎 Disclaimer version bump: raising `DISCLAIMER_VERSION` (src/lib/disclaimer.ts) shows existing users only the updated disclaimer sheet once Home is shown ("Our disclaimer has changed"), which can't be dismissed without accepting. One shared disclaimer component for onboarding, capture and update
- [ ] 🔎 At sign-in, the disclaimer acceptance (version + time) is copied to the account (`users.disclaimer_version`, `users.disclaimer_accepted_at`, `drizzle/0009`; `/api/account/disclaimer`), once per account and version; the server accepts only an existing version at a time not in the future, and never replaces a newer acceptance with an older one
- [x] Language picker in Settings, reusing the onboarding picker
- [ ] 🔎 "How it works" (`/demo`): an animated explainer in 8 chapters on what happens behind the screen. Evidence (time, place, fingerprint; an edited copy no longer matches) → locked on the device (encrypted tiles, the key stays in the device, the server holds scrambled data) → you decide when the AI looks (keys lent for one run, fingerprints checked, "seen" kept apart from "possible", copies and keys deleted) → a report wired to the moments in the video, follow-up question → safety on the device without AI, plan steps checked against official pages → statement built from the evidence, PDF, nearest police with travel time → lock screen widgets / controls, emergency services shown as icons (no country's numbers, so it fits everywhere) → logo colour shift + disclaimer. Drawn on a fixed 360×420 stage (RN + Skia, the real logo geometry), flows run vertically so RTL needs no mirroring; auto-play with Back / Pause / Next; Reduce Motion shows each chapter's final picture; all four languages. Opened from Settings → Help and "Watch how it works" on both intro screens
- [ ] Legal review of the disclaimer text; native review of the MSA and Darija strings

#### Sign-in rules (proposed, to confirm before Phase 3)
- Record first, sign in to analyze: anything on the phone needs no account; anything that touches the server does.
- The "Sign in to analyze" sheet says why, and analysis starts by itself after sign-in (no second tap). Cancelling keeps the draft untouched.
- After sign-in, upload only the incident being analyzed. Other drafts stay on the phone.
- Offline "Analyze": queue it and run it when back online (the first sign-in itself needs a connection). 🔎 Built: queued in the device database (survives closing the app), sent at launch, on reconnection, on return to the app and every minute while waiting; retried with growing waits (1, 5, 15, 30 min) after a failed send with a connection, then dropped with an error toast; the Analyze button and the report screen say "Waiting for a connection / for Wi-Fi", with Cancel.
- Sign-out and account deletion ask whether to keep or remove local drafts on this phone. 🔎 Built: sign-out offers "Sign out" (keep) or "Sign out and remove" (erases this device's incidents and readable copies; server copies stay with the account); account deletion already asked.
- Sign-in entry points: the Analyze sheet, Settings → Account, the paywall. Apple sign-in on iOS only.

### Phase 5 — Capture & local drafts
- [x] Camera: video (default, 60s free) + photo toggle, flash, flip, timer, permission flow (60 s per clip for everyone: plans don't unlock longer clips; more video in one incident costs more credits, Phase 11)
- [x] Camera for someone under stress: screen never sleeps while open (a lock ended clips early); haptics on start / stop / photo / saved / failed; clip limit visible (`00:42 / 01:00`, red + buzz in the last 10 s, clear "limit reached, saved" message); pinch to zoom + `1×` reset; scene location saved to a new incident with its first capture (only if location is already allowed, never asked here; not shown on screen); "What to film" tips (button under the flash); last-capture thumbnail + count (tap = Done); low-storage warning. Emergency strip kept
- [x] Voice note (2 min, live waveform, playback) + typed description (500 chars, autosave)
- [ ] 🔎 Incident type picker (6 types + "Not sure" / Other)
- [ ] 🔎 Location (automatic for a fresh incident once allowed, otherwise one tap) + reverse geocoding; recording works if denied
- [x] Local draft storage (expo-file-system + expo-sqlite, versioned migrations), works offline and signed out
- [x] On-device SHA-256 hashing of each file at capture
- [ ] 🔎 Video kept at 720p: the camera asks for 720p on both platforms (iOS applies it too, falling back to `.high` when a device can't); any video still larger (that fallback, or a picked file) is re-encoded on iOS by the local module `modules/video-compress` (AVFoundation 1280×720, H.264/AAC, orientation kept) before it's fingerprinted and encrypted; the raw file's fingerprint is kept in the chain of custody. Android records 720p already. Needs a new native build

- [ ] 🔎 Photos and videos from the gallery (`expo-image-picker`, system picker, no photo-library permission): from the camera (the last-capture spot opens the gallery before the first capture) and from the incident's evidence. Each file goes through the same save path as a capture (fingerprint, 720p on iOS, encryption, readable copy deleted), marked with its origin (`library`, or `library_undated` when the file has no date): a photo keeps its EXIF date, a video its creation date (`videoCreationDate`, native), dates before 2000 or in the future ignored; an older dated file moves the incident's start back. Never given the scene location. Videos over 5 min, files too large and other formats are skipped with one toast; the picker never offers more than the incident can still hold. The report, key moments and PDF show no clock time for undated files, and the AI is told not to assume a gallery file was taken at the incident's place or time. Server: `evidence_items.origin` (`drizzle/0018`). Replaces the developer "Upload video" button. Needs a new native build
- [ ] 🔎 "Add details" screen (design/draft-dertails-screen-ui.png): evidence carousel + full-screen viewer, edit/delete evidence, add more from the camera, delete draft
- [ ] 🔎 Data safety: revision per incident, files deleted only after the database commit, orphan-file sweep at launch, voice note saved even when leaving mid-recording
- [ ] 🔎 Inngest incident events: idempotent per record (draft, evidence, deletions), edits debounced per incident (latest revision wins); metadata only, never content or coordinates

### Phase 5b — Evidence privacy & security
- [ ] 🔎 Evidence lock: Face ID / fingerprint / passcode before Add details, the evidence list and the viewer; relocks when the app goes to the background (after any in-progress save); a just-recorded incident opens without unlocking; outcome reported to Inngest
- [ ] 🔎 App switcher privacy: iOS blurs the app when it's not in focus; Android hides evidence screens from recents and screenshots (FLAG_SECURE)
- [ ] 🔎 iOS file protection: `NSFileProtectionCompleteUnlessOpen` app-wide — closed evidence files can't be opened while the phone is locked (applies to files created from this build on)
- [ ] 🔎 Evidence encrypted by the app itself, on top of the OS protection (Phase 5c): readable copies exist only while evidence is unlocked

### Phase 5c — Encrypted evidence (zero-access storage)
> Branch `encrypted-evidence`, merged into `main`. Decided: zero-access storage (AI analysis keeps working) + recovery passphrase. Migrations: device DB v4, server `drizzle/0005_encrypted_evidence.sql` (applied to dev). New server secret `EVIDENCE_GRANT_KEY`. No new native build: AES comes from `expo-crypto` (already in the build); new JS dependency `@noble/hashes` (Argon2id).
>
> Checked on the iOS simulator: an existing video encrypted at launch (file starts with `CHEV`, no video structure, incompressible); thumbnail and playback from the decrypted copy, byte-identical to the original (same SHA-256); the copy deleted when the app leaves the foreground and at launch; the server copy replaced by `.chv` and the readable `.mp4` gone from ImageKit (404). Still to check (blocked by the dev server running out of memory): a full analysis with released keys, and saving / restoring the recovery passphrase (Argon2id itself took a few seconds on the device).
- [ ] 🔎 CHEV1 format (`src/lib/vault/format.ts`, shared app/server): one random 256-bit key per file, AES-256-GCM in 1 MiB chunks (STREAM: counter + last-chunk flag, header authenticated, file id bound) — no reordering, truncation, swapping or tampering goes unnoticed
- [ ] 🔎 On the device: every capture is fingerprinted (SHA-256 of the original), encrypted into the incident folder, and the camera's readable file deleted; files saved before encryption are encrypted at launch. Master keys in the keychain (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`, never synced); each file key sealed with a master key
- [ ] 🔎 Viewing: decrypted to a private temporary copy for the visit, deleted when evidence relocks (app leaves the foreground) and at launch. Thumbnails, player, voice notes, PDF export read through it
- [ ] 🔎 Download: "Save a copy" in the viewer decrypts on the device and opens the share sheet (Save Video / Files)
- [ ] 🔎 Storage: uploads are the encrypted file (`.chv`); the server refuses unencrypted manifests and checks the encrypted size; incidents sent before encryption are re-sent once per account and their readable copies deleted from ImageKit
- [ ] 🔎 Analysis: the device releases the run's file keys; sealed with the server grant key, bound to incident + version + file, never in queue events or step results; decrypted in memory only, checked against the capture fingerprint, sent to Gemini; keys and Gemini copies deleted when the run ends (ready, failed or crashed) and expired grants swept every 15 min
- [ ] 🔎 Recovery passphrase (Settings → Evidence protection): keyring sealed on the device with Argon2id (19 MiB, 2 passes) + AES-256-GCM, bound to the account; stored opaque on the server; restore on a new device brings back the keys and the incidents (encrypted files downloaded and checked). Account deletion deletes the backup
- [ ] 🔎 Files added from the gallery (Phase 5, replaced the developer "Upload video" button) go through the same save path: the picked file's copy is encrypted and deleted; the original in Photos is untouched
- [ ] Not done: the server still holds a whole file in memory while preparing it for Gemini (fine below ~150 MB); Android device check; legal/privacy copy update for the new guarantees

### Phase 6 — Upload & evidence (ImageKit)
- [ ] 🔎 API route: short-lived ImageKit upload auth (private files, per-user folder) — `POST /api/incidents/analysis` signs a V2 JWT per file that pins folder, name and privacy
- [ ] 🔎 Direct client → ImageKit upload with progress + automatic retry (`File.upload`, 3 attempts, progress on the Analyze button)
- [ ] 🔎 API route: register incident (idempotent by the phone's incident id) + evidence (file ID, size, client hash)
- [ ] 🔎 Server cross-check (path, privacy, size via ImageKit file details: `POST /api/incidents/:id/uploads`). The local copy is kept (evidence stays on the phone)
- [ ] 🔎 Re-hash: every file is checked twice before it goes to Gemini — the stored encrypted file against its upload fingerprint, then the decrypted original against the phone's capture hash; a mismatch is not analysed (`integrity_mismatch`)
- [ ] 🔎 ~~Signed URLs for viewing evidence; thumbnails through ImageKit~~ — replaced by encryption (Phase 5c): evidence is viewed from the device (decrypted there); storage only serves encrypted files, through 10-minute signed links, for restoring on a new device
- [ ] 🔎 "Upload videos on Wi-Fi only" (Settings → Uploads, off by default, on the device): an incident with a video waits for Wi-Fi (queued, sent by itself on Wi-Fi; "Send now on mobile data" on the report screen); photos and voice notes go on any connection; also respected by the background re-send of older copies. Connection type from `expo-network` (new native build; until then the setting says it takes effect after the update)
- [ ] 🔎 Chain of custody, on both sides, each a hash chain per incident (`src/lib/custody/model.ts`: editing, removing or reordering an entry shows): device log (`custody_events`, device DB v5: recorded, reduced to 720p, encrypted, opened, copy saved, uploaded, queued, sent for analysis, restored, deleted) and server log (`evidence_access_log`, `drizzle/0006`: registered, replaced, upload checked / rejected, keys granted, decrypted and checked in memory, integrity failed, given to the AI, AI copy deleted, keys deleted, download link created). Fingerprints, sizes and reasons only. Incident details → "Evidence history" shows both, checked on the device ("intact" or where it was altered)

### Phase 7 — Background pipeline (Inngest)
- [x] Inngest client + `/api/inngest` route + local Inngest Dev Server (`npm run inngest:dev`), `/api/events` with a validated event catalog. Functions so far: onboarding, settings, emergency (calls + number edits), incidents, security, auth, users (Clerk sync), analysis request, incident deletion, account deletion, region (research emergency numbers, record install country), guidance plan, guided documents, expired key-grant sweep (every 15 min)
- [ ] 🔎 `incident/analysis.requested` function: steps, retries, idempotency by incident + analysis version (`src/server/analysis/pipeline.ts`)
- [ ] 🔎 Incident status transitions (`uploading` → `queued` → `processing` → `ready` / `failed`; stalled after 20 min). Follow-up questions don't block: the report is ready, answers feed "Update report"
- [ ] 🔎 Status API route (`GET /api/incidents/:id`) + report screen polling every 3 s
- [ ] 🔎 Failure state with retry action in the app (reason shown; evidence untouched)

### Phase 8 — AI analysis (Gemini)
- [ ] 🔎 Gemini client (server only, REST) + structured JSON output schema + backend validation (`src/server/analysis/validate.ts`)
- [ ] 🔎 Media goes ImageKit → Gemini Files API from the Inngest step (signed 10-min URL, never through an API route), decrypted in memory with the keys released for that run; the Gemini copy is deleted when the run ends (no 48 h cache any more: zero-access storage, Phase 5c)
- [ ] 🔎 Analysis prompt: observed vs interpretation vs the person's account, uncertainties, missing information, type reclassification, region-aware reading of local context (the AI can add a danger signal; the on-device safety rules decide what's shown, Phase 9)
- [ ] 🔎 Screening before each analysis (`src/server/analysis/screen.ts`, Inngest step `screen-evidence`): one fast call over every prepared file (low media resolution, low thinking, `GEMINI_SCREEN_MODEL` / `GEMINI_SCREEN_THINKING`, default the analysis model) gives each file a verdict: relevant / unrelated / empty / uncertain. Leans to keeping: only a high-confidence "unrelated" or "empty" drops a file; a skipped file, an unreadable answer, a failed call or a 45 s timeout keeps everything; the decision is made in code. Dropped files are listed in the report's evidence ("Not related to an incident" / "Nothing to see or hear, not analyzed"); nothing left → the run fails as `not_an_incident`, no credits used, and the report screen says "This doesn't look like an incident" with Add evidence
- [ ] 🔎 Follow-up questions: up to 3 in the report, optional answers: typed, tapped from 2–4 suggested choices the AI gives with the question (validated: short, none when it needs the person's words), or spoken (mic button, below)
- [ ] 🔎 Answers → "Update report" (new analysis version with the answers as the person's information)
- [ ] ~~Curated KB injected for the 6 known types~~ — replaced by Phase 9b: official sources researched per country and topic, each claim checked against its page; the report itself stays free of guidance
- [ ] ~~"Other" type: Google Search grounding + "not verified" badge~~ — replaced by Phase 9b's verification statuses (verified / general / requires confirmation / could not verify / source unavailable)
- [ ] 🔎 Token usage tracked per analysis (`analyses.input_tokens` / `output_tokens`); cost not computed yet
- [ ] 🔎 Unit tests (`npm test`, no paid calls): AI output validation, transcription parsing, pipeline, service rules, guidance (relevance, jurisdiction, source checks, places, progress, documents, safety), encrypted evidence (format, keys, backups, grants, server rules), billing (free analysis, credits, packs, refunds, webhook, purchase emails), push, rate limits, places routing, app links, account export, review rules, incident filters, notification inbox, screening, gallery dates (EXIF), language options, when it happened, daily AI ceiling, minimum app version, retention, question choices, Morocco numbers — 264 passing (57 suites)

### Phase 9 — Report & incident management
- [ ] 🔎 Report screen (`/incident/[id]/report`): summary, category, key moments, timeline, findings, transcripts, the person's account, interpretations, evidence, missing information, limitations, questions. A "What to do next" card opens the Next steps (Phase 9b); the report itself holds no guidance
- [ ] 🔎 Danger flag: the same on-device safety rules as Next steps put the safety check and the emergency numbers at the top of the report (calls recorded with `screen: "report"`)
- [ ] 🔎 Incident detail: report + evidence + actions. After the evidence, an "AI report" section once the incident was sent: the summary (opens the report) and Read report / Next steps / Share; "Being analysed…" (pulsing) or "couldn't be finished" while it's not ready; skeleton while loading
- [ ] 🔎 Delete incident → Inngest cascade (Neon + ImageKit folder + Gemini files); guidance plans, progress, documents and key grants go with it (foreign keys)
- [ ] Delete account → full purge: 🔎 Clerk + Neon done (Face ID / passcode confirmation, Inngest job, idempotent, choice to keep or erase incidents on the phone); 🔎 incidents, ImageKit evidence folder, Gemini files and the recovery-passphrase backup now purged too

### Phase 9b — Guidance (Step 6) and guided actions (Step 7)
> Branch `guidance-and-guided-actions`, merged into `main`. Report → "What to do next" → plan. Migration `drizzle/0004_guidance_and_documents.sql` (applied to the dev database). Walked through on the iOS simulator (Darija, light + dark): safety check, plan, questions → refreshed plan, evidence checklist, factual statement (edit, regenerate with added details, review, PDF), nearby police (typed place + near me) with Apple Maps directions, country picker.
- [ ] 🔎 Safety first, on the device, no AI: rules read the report in EN/FR/MSA/Darija (injury, weapon, fire, threat, assault; negations ignored) → calm "is anyone hurt?" check or urgent emergency numbers, outside the evidence lock. The AI can add a signal, never remove one
- [ ] 🔎 Jurisdiction = the incident's frozen region (never the language or current position); flagged when only a guess; unknown → no procedures and a "Where did it happen?" country picker; a confirmed country is remembered. No Morocco fallback
- [ ] 🔎 Official sources, live for every plan (no RAG, no knowledge base, no cache): per topic, Gemini with its built-in Google Search + URL context tools (`GEMINI_RESEARCH_MODEL`, default the guidance model) gets a case brief (jurisdiction incl. city, category, date, summary, the person's answers; never recordings or current position; queries must carry no names or numbers) and searches in the jurisdiction's own languages. A round without real search queries (grounding metadata) is thrown away; claims citing a site the search didn't return or read are dropped. Each claim checked in code: exact passage on the page, numbers and phone numbers in the passage, official site by generic rules only (government domain patterns, or a public body identified by the search on the country's own domain; no per-country list), law or procedure in force (proposed / outdated / unclear / disputed → requires confirmation, with a note). Nothing official verified → one more round with what went wrong (links and our findings only, never page text); two rounds at most. A missing state or province becomes one question. Verified official numbers get a Call button. Only the plan keeps its claims (statement, passage, link); fetched pages and search results are discarded. Statuses: verified / general / requires confirmation / could not verify (folded away) / source unavailable. `drizzle/0011` drops the old `guidance_sources` cache (applied to the dev database, Phase 2)
- [ ] 🔎 Plan: one text-only Gemini call from the report; fixed action catalog (12 types), priorities, dependencies (cycles removed), alternatives, questions; no digits, links or phone numbers in the AI's own words; Inngest job (idempotent per version, one at a time, stall → retry), previous plan kept on failure
- [ ] 🔎 Progress per action type with history (survives refreshed plans): done only by a reviewed document, answered questions, or the person's word ("I've done this", labelled as not checked). Answers carry over to the next plan (ids scoped per plan version, so they never prefill a different question) and feed the documents, so nothing is asked twice
- [ ] 🔎 Nearby help: OpenStreetMap (Overpass → Nominatim fallback) or Google Places when `GOOGLE_PLACES_API_KEY` is set; categories limited per action; point rounded to ~100 m, not stored or logged; near me (asked on tap only) / near the incident (on-device location) / somewhere else (geocoded, incident's country first). Straight-line distance only, provider hours never turned into "open now", validated E.164 phones only; Directions/Details open Apple or Google Maps; Call opens the dialer
- [ ] 🔎 Documents: evidence and insurance checklists (no AI; "required" only from a verified official claim); factual statement, timeline, draft complaint (Gemini, validated: every number must be in the report, "observed" needs a real observation, times from the report's timeline, missing details asked not guessed). Edit, save, review, export PDF to the share sheet; never sent anywhere
- [ ] 🔎 Screens: Next steps (safety, where it applies, "Do this next", in-app progress that never claims an official matter is settled, questions, plan by priority, limitations), action workspace, nearby help, documents, country picker; all four languages, RTL, light/dark, skeletons instead of spinners; toasts per AGENTS.md rule 6
- [ ] 🔎 AI wording rules enforced in both prompts: "device", never "phone", for the hardware; no numbers, links or phone numbers in the AI's own words
- [ ] 🔎 Official PDFs are read too (server only, `unpdf`): up to 10 MB / 80 pages / 20 s, text normalised (NFKC, for Arabic presentation forms); a passage found verifies the claim like a page, one not found leaves it "requires confirmation" (extraction can split passages), a scan (no text) stays "requires confirmation"
- [ ] 🔎 Travel times: "about 6 min by car" next to the straight-line distance, from OSRM (`OSRM_URL`; public demo server for development, self-hosted in production) or Google Routes (`GOOGLE_PLACES_API_KEY` with the Routes API). One request for all results, 4 s limit; no provider or a failure → distance only, never estimated
- [ ] 🔎 Nearby help → Somewhere else → "Choose on a map" (iOS 17+, Apple Maps via expo-maps, already in the build): a fixed centre pin over a movable map, starting from the last searched point or the incident's place (else Morocco); "Search here" searches around the centre. Android: no map picker by decision — near me (detected location), near the incident, or a typed place
- [ ] 🔎 Credits gating (Phase 11): analyses need the free analysis or AI credits; recording, evidence, reports and emergency numbers never do

- [ ] 🔎 Simpler Next steps (branch `enhanced-next-steps`): one obvious thing to tap on every screen.
  - Next steps: "Step 2 of 5" bar → "Do this next" card with a Start / Continue button → "Quick questions (n)" card when some are unanswered → "All steps" as one numbered checklist (✓ when done, "Right now" tag for urgent ones) → "About this plan". The priority groups, the AI overview, limitations and the disclaimer moved to About this plan; a missing country is still asked for on the main screen
  - Questions on their own screen with one button, "Save and update plan" (saves, then prepares the plan again)
  - Action screen: title and what to do → the step's own tool as the main button (its document: Prepare / Continue / View; help nearby; or Answer the questions) → How to do it → "More details" folded (why, what to have ready, official sources, other tools, limits) → "I've done this" (main button only when the step has no tool) and a quiet "Not relevant to me". The "I'm on it" button was removed

- [ ] 🔎 The field being typed in stays in view (`KeyboardAwareScrollView` + `useRevealInput`): on focus and on each keystroke after scrolling away, the screen glides (native animated scroll) to put the field just above the bar, using the bar's real height and the keyboard's position; a field already in view doesn't move. Report answers, incident description, Next steps questions, document text and missing fields
- [ ] 🔎 Bottom bars ride on top of the keyboard (`KeyboardStickyFooter`, Reanimated keyboard tracking; a later move to react-native-keyboard-controller changes only that file): typing never hides the main action. Report (What to do next / Update), incident page (Analyze), Questions (Save and update plan), documents (Save + Mark as reviewed side by side, Export stays in the page)
- [ ] 🔎 Report screen sticky bar: "What to do next" always at the bottom while reading (replaces the card at the top of the report), and, only when something changed, a slim strip above it ("New since this report: answers (2) · new evidence (1)" + Update)
- [ ] 🔎 "Update report" only when the analysis would see something new: answers to the report's questions, evidence added or removed, or the description / type / city edited since it was sent (the device records each run's inputs; without a record, the report's own evidence list is the reference). Above the button: "New since this report: answers (2) · new evidence (1)". Nothing new: no button, and a line on how to get an updated report

### Phase 10 — Notifications (Expo push + Resend)
- [x] expo-notifications (Expo push service → APNs / Firebase Cloud Messaging): token registration per signed-in device → `push_tokens` (moves to whoever signs in on the device, removed at sign-out and account deletion, dead tokens dropped from tickets and receipts 15 min later)
- [x] Permission asked at a useful moment, never at launch: a short explanation then the system prompt, once, after sending an analysis or starting a plan; Settings → Notifications shows On / Off / Not set and asks or opens the system settings
- [x] Pushes (Inngest `push-notify`, idempotent per incident and version): report ready / updated / failed, next steps ready / failed, document ready / failed, recovery passphrase changed on another device. Each device in its app language; Android channels "Reports" and "Security"
- [x] Privacy: notifications never carry incident content (no summary, place, type or names), only "your report is ready" and a link; private on the Android lock screen. A tap opens only known app screens (allowlist), behind the evidence lock
- [x] Setup: EAS project ID, Firebase `google-services.json` + FCM V1 key in EAS, APNs key in EAS (paid Apple account), new native build. Confirmed on iPhone
- [ ] 🔎 While a report or plan is prepared, the screen says the person can leave and how they'll know: notifications on → "We'll send you a notification when your report / plan is ready"; off or not set → "Turn on notifications to know when it's ready" with a Turn on notifications button (system prompt, or Settings if refused); read again on return from Settings. Also on the "updating" banners
- [ ] 🔎 Android device check (permission prompt, "report ready" push, tap opens the report)
- [ ] 🔎 Notification inbox (Settings → Notifications → Inbox, signed in only): every push the person was sent, newest first, kept on the server (`notifications`, `drizzle/0017`; `GET/PATCH/DELETE /api/notifications`). It's recorded by the `push-notify` job before sending (once per event, even when no device gets it), and holds only the kind and where it leads, like the push. Tap = open it and mark it read; mark read or delete one or all (changes show at once and are undone if the server refuses; error toast; success toast on delete). Unread count on the Settings tab (native badge, locale digits) and on the Settings row (`CountBadge`). Tapping a push marks matching entries read; signing out clears it from memory. Notifications about deleted incidents aren't listed; account deletion removes them; included in Download my data. Shows the 100 newest; skeleton rows while loading, error with Try again
- [x] Registration only when something changed: asking the system for the token always fires "token changed", so the device token last seen tells a real rotation apart; one registration at a time, and the server is told once per launch per token and language (an earlier version looped, flooding the server and heating the device)
- [ ] 🔎 Resend: "report ready" / "couldn't be finished" email, sent only when the notification reached no device (none registered, notifications off, or every device rejected), so nobody gets both. In the incident's language, nothing about the incident in it; to the verified account address; idempotent per event. Settings → Notifications → "Report emails" switch (on by default, saved with the account: `users.ready_emails`, `drizzle/0008`; `/api/account/preferences`)
- [ ] 🔎 Email buttons that open the app: "Open my report" (ready) / "Open and try again" (couldn't finish) link to `https://<APP_LINKS_URL or API_ORIGIN>/open?to=<screen>&l=<language>` (email apps block `chameleonaiapp://`). The page opens the app on that screen (iPhone: the app link; Android: Chrome's intent link), with an "Open in Chameleon AI" button if blocked; same allowlist as notifications, branded, light/dark, four languages, RTL; the evidence lock still applies. Plain-text emails get the link as text. Later, with a real domain: Universal Links / App Links open the app without the page
- [ ] 🔎 Resend: subscription notices — built as Phase 11's purchase emails (receipts, renewal, credit pack, refund, auto-renew off, payment problem)
- [ ] 🔎 Resend: email a report PDF to self or another address (AI report → Share → Send by email). Email built on the server from the stored report, in its language, with the app identity; PDF attached; replies go to the sender; max 10 per person per day (`report_emails`, `drizzle/0003`)

### Phase 11 — Monetization (RevenueCat)
> Branch: `chameleon-ai-monetization`. Details, policies and the dashboard checklist: [docs/monetization.md](docs/monetization.md); Test Store setup and test list: [docs/revenuecat-test-store.md](docs/revenuecat-test-store.md); the original brief: [docs/writing-block.md](docs/writing-block.md). Replaces the earlier "2 free analyses a month / `pro`" idea: weekly and yearly plans with AI credits, one free analysis, credit packs.
- [x] RevenueCat SDK (`react-native-purchases` + `-ui` 10.16.0, pinned: 11.0.0 needs `PurchasesHybridCommon 20.1.0`, not published on CocoaPods yet): Test Store key in development builds, platform keys in release; App User ID = Clerk user id (log in / switch / log out); our own log handler (a cancelled purchase is not an error; SDK errors are warnings in development, nothing in release). Confirmed: Test Store purchase on the iPhone simulator
- [x] Test Store set up: project, Test Store app and keys; `npm run revenuecat:setup` (REST API v2, idempotent, dry run by default) creates the entitlement `premium`, offerings `default` (`$rc_weekly`, `$rc_annual`) and `credits` (three packs) and the webhook; the five products were created in the dashboard (Test Store prices can only be set there, at creation: $1.99 / $29.99 / $1.99 / $4.99 / $9.99); `npm run revenuecat:check -- <user id>` shows what RevenueCat's API returns for one account
- [x] RevenueCat webhook `/api/webhooks/revenuecat` (auth header + optional HMAC) → `billing_events` → Inngest `billing-revenuecat-event` (re-reads the customer from the REST API v1); `POST /api/billing/sync` after purchases/restores; `GET /api/billing`. Confirmed: `INITIAL_PURCHASE` → `synced:weekly:true`
- [x] Migrations `0012`–`0015` (billing tables, ledger functions, free analysis per email) on the dev database
- [ ] 🔎 Paywall redesign (design/paywell-ui-screen.png): hero with the chameleon resting its elbow on the page's curved edge, the globe and lower body hidden behind it, the arm, paws and shield in front with a soft dark floating shadow (design/paywall-reounded-ellbows.png → two ImageKit layers `chameleon-elbows-base-v2.png` / `chameleon-elbows-front-v3.png`); lit white edge, soft shadow above it, glowing line behind. Below: title on two lines, one-line subtitle, 2×2 feature card, Yearly | Weekly switch (saving pill from store prices) showing one wide plan card (price, ≈ per week, AI credits in full, ★ Best value / Billed weekly / Current plan), Continue, one-line renewal terms, Restore · Buy credits · Terms · Privacy. Fits without scrolling. Light/dark, EN/FR/MSA/Darija + RTL; plans and prices live from RevenueCat offering `default`; offering missing → "not available"
- [ ] 🔎 Free analysis: one per account **and one per email address**, server-side (`billing_accounts`, `trial_redemptions`): every verified address from Clerk, canonicalised (Gmail dots, +tags, alias domains), stored only as a keyed fingerprint (`TRIAL_FINGERPRINT_KEY`, or derived from `EVIDENCE_GRANT_KEY`) that outlives account deletion (said on the delete sheet); throwaway mailboxes not eligible; reserved when queued, consumed when the report is ready, given back on failure; covers that incident's first Next steps plan too; never a store trial
- [ ] 🔎 Credit ledger on Neon: grants, charges, append-only ledger, SQL functions with a per-account lock; ledger sum = grants remaining
- [ ] 🔎 Allowances: weekly 24 per billing period, yearly 30 per month from the start of the paid year (lazy + hourly `billing-sweep`); unused don't roll over; grace keeps access without new credits; refund or early end revokes what's left
- [ ] 🔎 Costs per AI feature (whole credits, priced from measured token use, `src/server/billing/config.ts`): AI report 2 + 1 per started 30 s of video + 1 per started 4 photos + 1 for a voice note; "Update report" 1 + the same media part; Next steps 6 per plan version with a known country (live official research), 2 without; written document (statement, timeline, complaint) 1 each time it's written; checklists, PDF export and places free. Shown before every tap, `expectedCost` caps it (409 `cost_changed` → confirm dialog; an analysis queued offline keeps the cost the person saw, device DB `pending_analyses.expected_cost`; Send / Try again on a failed or unsent report shows its cost too, since a retry is charged again); 402 opens the paywall (no plan) or the credits screen (out of credits); nothing is uploaded or queued when it's known to be unpaid; a run that fails or is superseded gives its credits back (analysis, plan and document jobs settle their own charge; the sweep settles any left open by charge kind). Next steps and written documents no longer start by themselves: "Prepare my plan" / "Write it" with the cost (the free plan and checklists still do)
- [ ] 🔎 "How credits work" (`/credits-info`): what each feature costs, a worked example, what's always free, the free first incident, where credits come from; every number from `GET /api/billing`. Opened from the paywall ("What does a credit buy?"), the credits screen and every cost line; skeleton while it loads. Plan & credits activity says what each spend paid for (report, update, Next steps, document)
- [ ] 🔎 Credit packs (`credits_small` 15, `credits_medium` 45, `credits_large` 110): granted by the server from the verified webhook or RevenueCat's record, once per store transaction; don't expire; spent last; refunds remove what's left
- [ ] 🔎 Screens: Settings → Plan & credits (balance by kind, plan + renewal, next credits, free analysis, recent activity, change plan, buy credits, manage subscription, restore), Profile → Plan & credits card (plan, credits, next credits; "See plans" without a plan), `/paywall`, `/credits` (wait for the reset or buy a pack); cost line under Analyze and in the update strip; delete-account notes (cancel in the store; email fingerprint kept)
- [x] Unit tests: free analysis (per account and per email), allowances, costs, ledger, packs, refunds, webhook verification, analysis API refusing unpaid runs (PGlite, real migrations; 213 tests)
- [ ] Device tests left (docs/revenuecat-test-store.md): spend credits, buy a pack, renewal (every 5 min in the Test Store), expiry, restore, account switch, same email after deleting an account; then Android
- [ ] Rotate the RevenueCat secret keys (V1 server key and V2 setup-script key were pasted in a chat)
- [ ] App Store / Google Play: real products, In-App Purchase key, Play service account, platform SDK keys, store server notifications (docs/monetization.md checklist)
- [ ] Android `launchMode` `singleTask` vs RevenueCat's `singleTop` recommendation (decide before release)
- [ ] 🔎 Terms and Privacy pages: describe subscriptions, AI credits, refunds and the email fingerprint — written on the website (EN / FR / AR, effective 1 November 2026; also the FAQ "Plans and AI credits" and the delete-account page); redeploy the site, then legal review (Phase 16)
- [ ] 🔎 Purchase emails (Resend, `src/server/email/billing-email.ts` + `src/server/billing/receipts.ts`): receipts for a new subscription, a renewal and a credit pack (item, amount in the person's currency, billing, AI credits included, date, next renewal, store, order ID, account; "the store also sends its official receipt"), and notices for a refund, auto-renewal turned off (access until …) and a payment problem. Sent only from verified RevenueCat events, once per event (idempotency key = event id), in the app's language (`billing_accounts.language`, `drizzle/0016`, sent with GET /api/billing) with RTL; test purchases marked; "Open Plan & credits" button (`/settings/plan` added to the link allowlist). Until a sending domain is verified, every billing email goes to `EMAIL_TEST_RECIPIENT`; a refusal from Resend is logged and not retried forever

### Phase 12 — Pro features
- [ ] 🔎 Statement / complaint draft generation — built in Phase 9b (factual statement, timeline, draft complaint; from the report, never from a KB). Decided in Phase 11 (revised): each written document costs 1 credit each time it's written; checklists stay free
- [ ] 🔎 PDF export (report + evidence list + hashes + timestamps) → native share sheet: AI report → Share → Export PDF. Made on the device (expo-print) with key-moment frames and photos; needs a new dev build (expo-print, expo-sharing, expo-image-manipulator). Decided in Phase 11: free (no AI involved)

### Phase 13 — Fast access to recording (outside the app)
> Incidents happen without warning. Opening the app → Home → Record → start is too slow, so the user needs a way to start recording directly. Branch: `fast-access-to-recording`.
>
> Every entry point opens one of two links: `chameleonaiapp://record?mode=video|photo` (camera open, ready) or `chameleonaiapp://call?id=<entry id>` (calls one of the person's own emergency numbers; a link can never dial a number that isn't in their list). Widgets, controls and tiles show the app's language (Darija included) and the person's numbers for their region: the app writes them to storage the widgets can read (iOS App Group, Android shared preferences) whenever they change. iOS widgets need iOS 17+, controls iOS 18+.
- [ ] 🔎 13.1 Links: `record?mode=` opens the camera in that mode; `/call` route dials an entry of the person's list (works during onboarding too); every launch is tracked (`app/fast-access.opened` with source + action) and shows in Inngest
- [ ] 🔎 13.2 App icon quick actions (long-press): Record video, Take photo, Call {first number of the strip}; titles follow the app language, the number follows the region and the person's list
- [ ] 🔎 13.3 Shared data: local Expo module `fast-access` that saves the widget data (labels + numbers) and refreshes widgets, controls and tiles
- [ ] 🔎 13.4 iOS widget extension (`targets/widgets`): Record widget (small = video, medium = video + photo), Emergency numbers widget (tap a number to call it; small = first number, medium = 4), Lock Screen widgets (record, call)
- [ ] 🔎 13.5 iOS controls (Control Center, Lock Screen buttons, Action button; iOS 18+): Record video, Take photo, Call emergency
- [ ] 🔎 13.6 Android home screen widgets: Record (video + photo) and Emergency numbers (tap to call), light/dark
- [ ] 🔎 13.7 Android Quick Settings tiles: Record video, Call emergency
- [ ] 🔎 13.8 Native names and descriptions (widget gallery, controls, tiles) in English, French and Arabic (Darija phones show Arabic there; the content itself follows the app language); Inngest function `fast-access-opened`; lint + typecheck clean, widget extension compiled for the simulator, Android module compiled and manifest merged (scratch prebuild)
- [ ] 🔎 13.9 Instant camera from a shortcut, even after the app was closed: no intro and no slide-up; the native splash stays only until the camera screen draws; the camera mounts on the first frame (last known permission); region detection and widget sync wait 4 s. iOS controls hand their request to the app natively (read on the first frame) instead of a link that only arrived after Home; quick actions are read at launch too
- [ ] 🔎 13.10 Branding: the Chameleon AI symbol (SF Symbol made from the small-size logo) in the iOS widgets, the Record Lock Screen widget and the Record video control; the logo in the Android widget headers and on the Record tile
- [ ] 🔎 13.11 Emergency numbers call without opening the app: iOS 18+ widget numbers and the Emergency call control go straight to the system "Call / Cancel" prompt (intent in the widget extension); Android widget numbers and the Call tile open the dialer with the number. Each call is written down natively and reported by the app on its next run (same `app/emergency.call-started` event, `screen: "shortcut"`). iOS 17 and the Lock Screen call widget still go through the app
- [ ] 🔎 Siri / App Shortcuts (iOS 16+): "Record with Chameleon AI", "Take a photo with Chameleon AI" (and variants) for Siri, Spotlight, the Shortcuts app and the Action button, in English, French and Arabic. `plugins/with-app-shortcuts.js` adds `plugins/app-shortcuts/AppShortcuts.swift` + `AppShortcuts.xcstrings` to the app target only (one provider per app; the widget extension compiles `_shared`). Each leaves its request natively like the controls, so the camera opens on the first frame (counted as source `control`). Checked: Swift typechecks against the iOS 16.4 SDK, a scratch prebuild puts both files in the app target's Sources / Resources only. New native build
- [ ] Google Assistant ("Hey Google, record with Chameleon AI"): App Actions only work for apps published on the Play Store; before that, only testable with Android Studio's App Actions test tool. Do it with the Play Store release
- [ ] iOS Locked Camera Capture extension (record without unlocking; iOS 18+)

### Phase 14 — Observability & hardening
- [ ] 🔎 Sentry in app (+ source maps), API routes, and Inngest functions: app wrapped, every API route uses `withSentry`, AI calls traced (`withAgentRun`, Gemini + OpenAI); source maps uploaded by the Sentry Expo plugin and Xcode build phase on release builds; Inngest functions traced and reported after their last retry (`@inngest/middleware-sentry`, function and event names only, never event data)
- [ ] Track: pipeline step failures (🔎 Inngest functions reported to Sentry after their last retry), Gemini latency/cost (🔎 traced per AI call with `withAgentRun`, no prompts or outputs), upload failures (app side: in Sentry with `feature: record`/`vault` tags; no dashboard or alerts yet), 🔎 purchase failures (Phase 11: `capturePaymentError`, tagged by operation, cancellations ignored). To do: Sentry alerts for failed analyses and a latency/cost dashboard
- [ ] 🔎 Rate limits (`src/server/rate-limit.ts`, `rate_limits` table, `drizzle/0010`): fixed windows counted in Postgres (shared by every server instance), keys hashed (no IP or account id stored), fail open if the counter is down. `/api/events` 120/min and `/api/region` 30/min per connection; places search 40 per 10 min, starting an analysis 20/hour, Next steps plans 20/hour, documents 30/hour, Download my data 10/hour and purchase refreshes 30 per 10 min per account; 429 with `Retry-After`. The app keeps rate-limited events and sends them later
- [ ] 🔎 Empty, error and slow-network states: every API call has a time limit (`apiFetch`: 20 s, 30 s for analysis requests, 60 s for emailing a PDF; uploads keep their 45 s stall rule), so a stalled connection ends in the screen's error state instead of a skeleton for a minute. Every screen that loads server data shows an error with Try again (report, Next steps, documents, actions, Protection; fixed: the Share sheet kept its skeleton forever when the report couldn't load, and the chain of custody had no way to retry the server record); lists have empty states
- [x] No effect depends on Clerk's `getToken` (a new function every render): `useGetToken()` returns a stable one. Fixed silent request loops on the custody and Protection screens, the push setup and the offline queue
- [x] Evidence uploads run in the app's own session (iOS background sessions could lose the answer and hang on "Uploading"), with a 45 s stall limit and retries; a retry overwrites the same file
- [x] Release builds on a device: `API_ORIGIN` (in `.env`) tells them where `/api` is until the backend is deployed — the ngrok tunnel to `npm start`. Build with `npx expo run:ios --device --configuration Release --no-bundler` (without `--no-bundler` it takes port 8081 from `npm start`)

### Phase 14b — In-app reporting (App Store / Google Play)
> Google Play's AI-Generated Content policy: people must be able to report or flag offensive or wrong AI output without leaving the app. Apple: a way to report problems and reach the developer. Branch `in-app-reporting`.
- [ ] 🔎 Reports go to Sentry → User Feedback (`Sentry.captureFeedback`), one inbox, filterable by tags `report_target` and `report_reason`. A report carries the reason, what the person typed (≤ 1000 characters) and ids to find the item (incident id, report or plan version, document kind and date, place id and provider, country). Never incident content, evidence or AI text; the account email only when "Let us reply by email" is switched on. No screenshots (they could show evidence)
- [ ] 🔎 Where: under the AI report ("Report a problem with this report"), under Next steps (adds "Wrong or outdated official information"), under each AI document (statement, timeline, complaint), on each nearby place card (wrong place / phone / closed), Settings → Emergency numbers ("Report a wrong number", with the country), Settings → Help → "Report a problem" (bug / suggestion)
- [ ] 🔎 One sheet for all of them: reason chips (offensive or harmful, wrong or made up, missing something important, other…), optional details ("Other" needs a few words), privacy line, success toast / error toast; all four languages, RTL, light and dark
- [ ] Sentry: turn on email alerts for new user feedback (Sentry → Alerts), and review reports of offensive AI output promptly (Google expects action on them)

### Phase 14c — Professional touches
> Branch `professional-touches`.
- [ ] 🔎 Incidents: search (description, city, type name; case, accents and punctuation ignored, on the device), status chips All / Drafts / Waiting / Report ready / Couldn't finish (only when there are some), a filter panel (type, last 7 / 30 days, newest or oldest first), "No incidents match" + Clear filters. Rows show the real status (Report ready in blue, Couldn't finish in red) from `/api/incidents/statuses` (ids and statuses only) and the device's offline queue
- [ ] 🔎 Download my data (Settings → Privacy & security): one JSON file to the share sheet with the device's incidents (place, evidence details and fingerprints, device chain of custody, own emergency numbers) and, when signed in, the account's (`/api/account/export`: profile, preferences, incidents, reports, next steps, progress, documents, server chain of custody, emails sent, notification devices). Columns chosen one by one: never keys, storage paths, provider ids or token counts; photos, videos and voice notes not included (encrypted; "Save a copy"). 10 per hour
- [ ] 🔎 Rating prompt (`expo-store-review`, needs a new native build; skipped in older builds): only after marking a next step done or reviewing a document, never on an incident with safety warnings, not in the first 3 days, at most 3 times, 120 days apart (the system limits it further)
- [ ] 🔎 "Rate Chameleon AI" (Settings → Help): opens the app's store page on writing a review (iOS: `?action=write-review`; Android: the Play Store app, else the web page). Hidden until the app is listed: set `APP_STORE_ID` (iOS, digits) and `PLAY_STORE_LISTED=1` (Android) at release, then make the store build
- [ ] 🔎 Help & FAQ (Settings → Help): 9 questions (who sees my evidence, a lost device, what the AI does and doesn't, source statuses, offline, who sees my report, emergency calls, what notifications say, deleting data), one open at a time, four languages, RTL

### Phase 14d — Public website
> Merged in PR #8. Lives in `website/` (static, no dependencies; `build.mjs` → `dist/`), hosted on Cloudflare Pages at `https://chameleonai.pages.dev`.
- [x] Pages: home, features, privacy & security, FAQ, about, contact; legal pages Privacy Policy, Terms of Use, Disclaimer, Delete your account (the page Google Play asks for). The app's sign-in legal links point here (`EXPO_PUBLIC_TERMS_URL`, `EXPO_PUBLIC_PRIVACY_URL`)
- [x] English, French and Arabic (RTL; the build stops if a language is missing a key), light / dark / system theme
- [x] The "How it works" explainer ported to the web (same 8 chapters, timings and words; logo geometry read from the app's `chameleon-mark.ts` at build time)
- [ ] Darija version of the site (the app has it; the site has EN / FR / AR only)
- [ ] Own domain (also unlocks Universal Links / App Links and a verified Resend domain); then rebuild with `SITE_URL`
- [ ] 🔎 Update Terms and Privacy for subscriptions, AI credits, refunds and the email fingerprint (Phase 11) — written; redeploy the site
- [ ] 🔎 The app links to the site's Terms, Privacy, Disclaimer and Contact pages in its language (`EXPO_PUBLIC_WEBSITE_URL`, `src/lib/legal.ts`; the older `EXPO_PUBLIC_TERMS_URL` / `EXPO_PUBLIC_PRIVACY_URL` still work)
- [ ] 🔎 App Store screenshots: 6 English frames rendered from `marketing/app-store/src/index.html` (`render.sh`); French and Arabic after the English set is approved. The README uses the same screens (`.github/readme/`)

### Phase 15 — QA & v1 "done"
- [ ] Manual QA script: capture, offline drafts, upload, RTL in all 4 languages, push, purchases, quick actions/widgets, next steps + documents + nearby help, encryption (relock wipe, save a copy, passphrase restore on a second device)
- [ ] Full end-to-end run locally (dev server + Inngest Dev Server + tunnel), with logs confirming no media passes through API routes
- [x] Lint + typecheck clean (kept clean at every change; 264 unit tests passing)
- [ ] Legal disclaimer + privacy/consent copy reviewed

### Phase 16 — MVP hardening (before production)
> What the app still needs to be a solid MVP before the production step (hosting, store listings and release are not part of this phase). Ordered by priority inside each group.

**Finish and prove what's built**
- [ ] Device pass on iPhone for every 🔎 item, then a full Android pass (Android build, permissions, widgets, tiles, push, purchases, encryption, RTL). Android has never been checked on a device
- [ ] Remaining 🔎 checks from Phase 5c: a full analysis with released keys; saving and restoring the recovery passphrase on a second device
- [ ] Remaining Test Store purchase tests (Phase 11): spend credits, buy a pack, renewal, expiry, restore, account switch, same email after deleting an account
- [ ] Phase 0 spikes, now that the design changed: Gemini Files API limits for the largest allowed incident (several 60 s clips + photos + voice), and memory use when the server prepares a big file (the server still holds a whole file in memory; stream it instead)
- [ ] End-to-end run with logs (Phase 15) and the written QA script

**Reliability**
- [ ] Emergency strip always has a number to call: while a new country's numbers load, keep the fallback (112) tappable instead of showing only skeletons for up to 60 s (Phase 4c flag). Safety first, so this one goes before everything else
- [ ] 🔎 Gallery imports no longer get the device's current location: Add details fills the location by itself only within 30 min of a photo or video taken with the app's camera (`LocationRow` gets the latest camera capture; gallery files never count)
- [ ] 🔎 "When it happened" on Add details: from the evidence (the earliest dated photo or video) until the person sets it; undated gallery files only → "Add when it happened". iOS: the native calendar and time picker opens in place; Android: the system date dialog then the time dialog (`@expo/ui` DateTimePicker, no new dependency). Never in the future; "Use the time from my evidence" gives it back; new gallery files don't move a time the person set. Stored as `occurred_at_source` (device DB v8, server `drizzle/0019`), sent with the submission (older builds: evidence), told to the AI as the person's account, not a capture time; counts as an edit for "Update report"; kept by restore and in Download my data
- [ ] 🔎 Minimum supported version: every API request carries `x-app-version`; with `MIN_APP_VERSION` set on the server, `withSentry` (every route) answers older builds 426 `update_required` (webhooks, Inngest and /open send no version, so never refused). The app then opens "Update the app" (`/update-app`, outside the guards): store button once listed, else "install the latest version you were sent"; the emergency strip is on it and "Not now" goes back (recording, saved evidence and emergency numbers work without the server); shown again at most every 30 min. Only builds from this one on send their version
- [ ] 🔎 App error boundary: every screen (root `unstable_settings.screenErrorBoundary`, so headers and tabs stay) and the layouts themselves (root `ErrorBoundary`) show "Something went wrong" with Try again (and Go to Home on screens), light/dark, four languages; the error goes to Sentry (`feature: error-boundary`, fatal)
- [ ] Typed, validated env module for the app side (Phase 0): a missing `EXPO_PUBLIC_*` value fails clearly at startup in development
- [ ] Analysis cost cap: 🔎 server-side ceiling built: at most 150 credits charged per account in any 24 h (`DAILY_CREDIT_CEILING`, unreleased charges counted, a retry of an existing charge passes), past it 429 `daily_limit` with `Retry-After` and an info toast "Try again in about N h" (report, update, Next steps, documents; a queued offline analysis waits instead of failing). Still to do (you): a Google Cloud budget alert on Gemini spend
- [ ] Sentry alerts: failed analyses, failed plans, webhook errors, new user feedback (Phase 14, 14b); a latency/cost dashboard
- [ ] Database: confirm Neon point-in-time restore is on for the main branch; a dev branch for experiments so the dev database stays clean
- [ ] Integration tests for the API routes that matter most (analysis request with credits, uploads check, webhooks, account deletion), against PGlite like the billing tests

**Security & privacy**
- [ ] Rotate the secrets that were exposed (Neon password, RevenueCat V1 and V2 keys)
- [ ] Security review of the API routes: every route checks the Clerk session and that the incident belongs to the caller; input sizes are capped; webhooks reject replays
- [ ] Privacy copy matches what the app now does (zero-access storage, AI credits, email fingerprint, push/email content); store privacy labels (App Store "nutrition label", Google Play Data safety form) written from it
- [ ] Morocco: Law 09-08 / CNDP declaration for the personal data processed; note on filming third parties in the disclaimer
- [ ] 🔎 Morocco's emergency numbers confirmed against an official source (Phase 4c): 19 / 177 / 15 / 141
- [ ] 🔎 Retention: daily Inngest `retention-sweep` (03:30 UTC, `src/server/retention.ts`): notification inbox 180 days, RevenueCat webhook deliveries 180 days, install regions 400 days after last detection, rate-limit windows 2 days. Written into the Privacy Policy (EN / FR / AR, with the voice-answer line); redeploy the site

**Content quality**
- [ ] Native review of the MSA and Darija strings (app, emails, notifications, widgets)
- [ ] Legal review of the disclaimer, the Terms and the AI wording ("not legal advice")
- [ ] AI quality check: a set of real-looking test incidents (one per type, in each language, with and without speech) run through analysis and Next steps, read by a person; prompts tuned from what they find
- [ ] Accessibility pass: VoiceOver / TalkBack through Record, Analyze, Report and Next steps; Dynamic Type at the largest sizes; contrast in both themes

**Product gaps worth closing for the MVP**
- [ ] 🔎 Follow-up answers with chips and voice (Phase 8): suggested choices to tap, and a mic that dictates into the answer (`expo-speech-recognition`, `src/lib/speech/dictation.ts`): on-device recognition where the device has the language, otherwise the system's speech service (Apple / Google), nothing recorded; Darija uses ar-MA; mic hidden in builds without the module; refused permission → Open Settings dialog. Permission texts in app.json and `languages/` (EN / FR / AR). New native build
- [ ] 🔎 Siri / App Shortcuts for Record (Phase 13): built
- [ ] Onboarding measurement: a simple funnel from the Inngest events already sent (install → first capture → sign-in → first analysis → paywall → purchase) to see where people stop
- [ ] Product analytics decision: keep Inngest events only, or add a privacy-respecting analytics tool; either way, never incident content

**Developer workflow**
- [ ] CI on GitHub Actions: lint, typecheck and `npm test` on every PR (no workflow exists today), plus CodeRabbit (Phase 0)
- [ ] EAS: `preview` profile with its own environment (API URL, keys) so testers get an installable build that doesn't need the Mac running; `expo-updates` with channels for over-the-air fixes (not installed yet). The `preview` profile exists in `eas.json` but sets only `distribution: internal`, with no environment. It needs a hosted backend (Phase 17), so decide whether a minimal hosted backend (dev Neon branch, Inngest Cloud dev keys) comes into this phase
- [ ] Untrack the committed Gradle caches (`modules/*/android/.gradle/`) and ignore `.gradle/` (Phase 0 cleanup)
- [ ] README for the project: written (overview, features, architecture, getting started, scripts, structure); still missing the tunnel (ngrok → Metro), `API_ORIGIN` for release builds, the webhook setup (Clerk, RevenueCat) and the `revenuecat:check` script

### Phase 17 — Production (later)
> Not part of the MVP; listed so nothing is forgotten.
- [ ] Deploy the backend (EAS Hosting or another host), production Neon branch, production Inngest keys, separate Sentry environments; point `API_ORIGIN` at it
- [ ] Own domain: website, Universal Links / App Links, Resend sending domain
- [ ] App Store / Google Play: real products and prices, store keys in RevenueCat, server notifications, listings, screenshots, review notes for "legal advice" and recording-consent sensitivity
- [ ] Self-hosted or paid OSRM / Overpass / Nominatim, or Google Places and Routes

---

## Spec summary

**Product.** AI incident recording + guidance app for Morocco. Records evidence fast, preserves it with integrity and encryption (only the person can see it), analyzes it with Gemini, and gives step-by-step next actions grounded in official procedures checked against their sources (Morocco first, any country where sources are found). It's not a judge, it doesn't assign fault, and it doesn't replace emergency services or lawyers.

**Users.** People in Morocco facing accidents, theft, scams/fraud, harassment, disputes, property damage, or any other incident. Solo build, ~8–10 weeks.

**Platforms.** iOS + Android. The web output is used only for API routes.

**Languages.** EN, FR, MSA, Darija (Arabic-script output, input in Arabic script or Arabizi), all at launch, full RTL.

### In scope (v1)
- One-tap Record: video (default), photo, voice note, text. Works without sign-in, saved locally and encrypted on the device.
- Zero-access storage: uploads are encrypted; keys stay on the person's devices and are released only for an analysis they ask for; recovery passphrase for a new device; "Save a copy" to download.
- Permanent emergency strip (Morocco: 19 police, 177 gendarmerie, 15 Protection civile (ambulance and fire), 141 SAMU). Follows the detected country (numbers researched once per country, 112 until known) and the person's own list (services + personal contacts, per country).
- Fast access to recording from outside the app: app icon quick actions, home screen widgets (record + emergency actions), lock screen / Control Center button, Android Quick Settings tile. All open the Record screen directly.
- GPS + address (asked at first record; optional).
- Clerk sign-in (email + password, verified by a code + Google + Apple) required before upload/analysis.
- Photos and videos already on the device can be added from the gallery (keeping the file's own date, marked as from the gallery).
- Auto-upload with retry; local copy kept until the server confirms the SHA-256 hash; optional Wi-Fi-only video.
- Inngest pipeline → one round of 1–3 follow-up cards → report.
- Report: what appears to have happened, confirmed vs assumed facts, evidence, uncertainties.
- Next steps: safety first, a prioritized plan per incident, official information checked against its source (with an honest status), nearby help from a places provider, documents to prepare (statement, timeline, draft complaint, checklists).
- Live progress (polling) + push when ready.
- Freemium (Phase 11): free = unlimited recording, evidence, reports already made, PDF export and emergency numbers, plus one free analysis per account and per email address. Weekly plan = 24 AI credits per period; yearly plan = 30 credits per month; credit packs of 15 / 45 / 110 that don't expire. A report costs 2 + its media (video, photos, voice note), "Update report" 1 + media, Next steps 6 (2 without a known country), a written document 1 (Phase 11; `src/server/billing/config.ts` is the source). Clips are 60 s for everyone.
- PDF export via share sheet + email via Resend; Resend transactional emails.
- Delete incident / account → cascading hard delete.

### Out of scope (v1)
Ongoing chat per incident (v2-ready data model), web app, public share links, data auto-expiry, staging env, E2E suite, lawyer marketplace, authority integrations (nothing is ever submitted for the person). Guidance researches official sources live for any country; where few are online, the plan says so instead of guessing.

### Core flows
1. **First launch:** language → intro + disclaimer → Home. No sign-in wall.
2. **Record:** camera → optional voice/text → type → local draft. Can also start straight from a quick action, widget, or lock screen / Control Center button, skipping Home.
3. **Analyze:** sign in if needed → quota check → upload → verify → screening → pipeline → follow-ups → report → push.
4. **Act:** report → What to do next → safety check, plan, questions, nearby help, documents → review → PDF / share sheet.
5. **Manage:** list → detail → delete.
6. **Paywall:** after the free analysis, when the next paid AI run is asked for (no plan: the paywall; out of credits: wait for the reset or buy a pack). Never on launch, never blocks recording, saved evidence, reports or emergency numbers.

### Data model (Neon)
- `users` (built): clerk_user_id (PK), email, email_verified, first_name, last_name, image_url, clerk_created_at, clerk_updated_at, ready_emails, disclaimer_version, disclaimer_accepted_at, created_at, updated_at
- `incidents` (built): id (the device's id), user_id, type, description, occurred_at, city (never coordinates or address), language, region (country, source, status — frozen at first submission), status, analysis_version, failure, guidance_version / guidance_status / guidance_stage / guidance_failure, timestamps
- `evidence_items` (built): id, incident_id, kind, mime, size, duration, width/height, has_audio, sha256_client (original), encryption, key_id, wrapped_key (sealed with the person's master key), cipher_sha256, cipher_size, captured_at, origin (camera / library / library_undated), upload_status, imagekit file id/path, gemini file ref (only during an analysis)
- `analyses` (built): id, incident_id, version, status, model, transcribe_model, validated output JSON, failure, tokens, timestamps
- `reports` (built): id, incident_id, analysis_id, version, language, content JSON, answers
- `report_emails` (built): reports emailed per person (daily limit; recipient domain only)
- `guidance_plans` (built): incident_id + version, report_version, language, jurisdiction, status, content JSON (actions, questions, claims, sources), answers, models, tokens
- `guidance_progress` (built): incident_id + action_type, status, marked_by (app / person), history
- `incident_documents` (built): incident_id + kind, status, generation, content JSON (blocks with their basis, missing fields, checklist items), reviewed_at
- `evidence_key_grants` (built): data keys released for one analysis run, sealed with `EVIDENCE_GRANT_KEY`, expire after 2 h, deleted when the run ends
- `key_backups` (built): user_id → keyring sealed with the person's passphrase (opaque to the server)
- `billing_accounts` (built): user_id (PK), free analysis state, subscription copy from RevenueCat (plan, product, period, expiry, grace, renewal, refund), language (for purchase emails)
- `credit_grants` / `credit_charges` / `credit_ledger` (built): credits given (per period or pack), charges per analysis run, append-only history
- `billing_events` (built): RevenueCat webhook deliveries by event id
- `trial_redemptions` (built): keyed email fingerprints that took the free analysis (kept after account deletion, without the account id)
- `push_tokens` (built): token (PK), user_id, platform, language, last_sent_at
- `notifications` (built): id (the push event id), user_id, kind, incident_id, document_kind, read_at, created_at (the inbox; no content)
- `evidence_access_log` (built): server chain-of-custody events, a hash chain per incident
- `rate_limits` (built): hashed key + fixed window → count
- `emergency_numbers` (built): country_code (PK), status, numbers JSON, sources, model, researched_at, attempted_at
- `install_regions` (built): install_id (PK), country_code, source, ip_country_code, detected_at

### Architecture
- **App:** Expo Router screens in `src/app/`. Other code lives outside it. Drafts stay on the device until synced.
- **Backend:** Expo Router API routes, served locally by the Expo dev server for now. Code stays host-agnostic; production hosting is decided later. Clerk token verified on every request.
- **Local stack:** Expo dev server + Inngest Dev Server + dev build + tunnel for webhooks + Neon dev branch.
- **Encryption:** every file is encrypted on the device at save (CHEV1: per-file AES-256-GCM key, 1 MiB chunks); master keys stay in the device keychain; readable copies only while evidence is unlocked. The person's passphrase seals a backup of their keys (Argon2id) for a new device.
- **Uploads:** hash + encrypt on the device → ImageKit auth from an API route → direct upload of the encrypted file to ImageKit (private) → register metadata. Media never passes through our API routes, and storage never holds a readable file.
- **Gemini media:** for an analysis the person asks for, the device releases that run's file keys (sealed with the server grant key, never in queue events); the Inngest step downloads the encrypted file, decrypts it in memory, checks it and uploads it to the Gemini Files API. Keys and Gemini copies are deleted when the run ends.
- **Integrity:** client hash of the original at capture; server metadata cross-check; the encrypted file checked against its upload fingerprint and the decrypted original against the capture hash before analysis.
- **Inngest:** analysis pipeline, answers → report, guidance plans, guided documents, delete cascades, emergency-numbers research, expired key-grant sweep, pushes (recorded in the inbox) and "ready" emails, RevenueCat events and purchase emails, hourly billing sweep, Clerk user sync, app events. Retries + idempotency.
- **On the phone only:** incident drafts and evidence (encrypted), master keys, the person's emergency numbers (per country), the region cache. Never sent: coordinates, street address, contacts, the recovery passphrase. The description, city name and encrypted evidence are sent only for the incident the person asks to analyse (never in events). For nearby help, the chosen point is sent rounded to ~100 m when the person searches, and never stored or logged.
- **Webhooks:** Clerk, RevenueCat. Credits charged and checked server-side (ledger in Postgres).
- **Website:** static site in `website/` on Cloudflare Pages (marketing, FAQ, legal pages, delete-account page).
- **Sentry:** app + API + Inngest. **CodeRabbit:** PR reviews.

---

## Assumptions
1. Permanent emergency strip; AI-detected danger moves it to the top of the report.
2. Drizzle ORM + Neon serverless driver.
3. Local drafts in the app sandbox (expo-file-system + expo-sqlite), with OS-level encryption plus the app's own (Phase 5c).
4. expo-localization + i18next; switching LTR ↔ RTL applies live (Expo Router `LocaleProvider` + root `direction`), no reload.
4b. Evidence stays in the phone's iCloud / Google backup (decided: losing evidence is worse than a copy in the user's own backup). The files there are encrypted and their keys are device-only, so a restored phone opens them only with the recovery passphrase.
5. Video compressed to 720p.
6. Plans, prices and product IDs live in RevenueCat (offerings `default` and `credits`); the paywall reads them live. Test Store prices for now.
7. Credit allowances and costs kept in server config (`src/server/billing/config.ts`), so they can be tuned without a release.
8. The incident type chosen by the user is a hint; the AI may suggest a different one.
9. Polling (~3s), no websockets.
10. Local development first; prod instances and EAS profiles set up when hosting is decided.
11. Unit tests for AI parsing, quota/entitlements, webhooks; plus a manual QA script.
12. Account deletion purges everything (no legal-hold requirement).
13. Emergency numbers follow where the phone physically is (GPS → time zone → IP → region setting), not the VPN or the account. Morocco's list is reviewed by us and never replaced by a web search.

## Open risks / unknowns
1. **Production hosting deferred.** Because media never passes through the API, host limits matter less. Still to verify: Gemini's signed-URL media limits (fallback: direct client → Files API upload).
2. **ImageKit for video:** private files/signed URLs for video and audio, plan costs, untransformed originals.
3. **Legal accuracy:** no knowledge base any more (official sources are checked live, Phase 9b), but the plan wording, disclaimers and terms still need a Moroccan legal reviewer.
4. **Darija quality + RTL QA** need a native reviewer.
5. **Privacy:** Law 09-08 / CNDP declaration, third parties filmed in evidence, cross-border transfer, store privacy labels.
6. **Gemini cost** for video + grounding. Track per analysis and set a spend alert.
7. **Abuse:** free-analysis farming (limited by the per-email fingerprint and throwaway-mailbox block), uploads of non-incident content. Rate limits built (Phase 14); no daily spend ceiling yet (Phase 16).
8. **Store review:** "legal advice" sensitivity, recording-consent wording.
9. **Timeline:** 4 languages + RTL + PDF + grounding in 8–10 weeks solo is tight.
10. **Dev server memory:** with ~20 API routes Metro reached ~6.6 GB and stalled requests (an earlier run crashed out of memory). Always start it with `npm start` (8 GB); restart it when it slows down.
11. **Forgotten passphrase / lost device:** zero-access means nobody can recover evidence without the device or the passphrase. The app says so before a passphrase is set.
12. **Official sources:** many Moroccan official documents are PDFs, which can't be checked yet (shown as "requires confirmation"); public OpenStreetMap servers are often busy (set `OVERPASS_URL` or Google Places in production).

## Setup needed from you
- [x] OpenAI: `OPENAI_API_KEY` (emergency-numbers research). Official sources for guidance use Gemini Google Search grounding (`GEMINI_API_KEY`; billed per search query on Gemini 3+)
- [x] Gemini: `GEMINI_API_KEY` set and billing enabled (analyses run)
- [x] Evidence encryption: `EVIDENCE_GRANT_KEY` (32 random bytes, base64; command in `.env.example`) set in the local `.env`. Each production server needs its own
- [ ] Optional: `GOOGLE_PLACES_API_KEY` for nearby help (OpenStreetMap is used without it); `OVERPASS_URL` / `NOMINATIM_URL` for a paid or self-hosted OpenStreetMap instance in production
- [ ] Run `npm run db:migrate` on every new database (now up to `0019`; apply `0018` and `0019` to the dev database)
- [ ] Clerk Dashboard: Password turned on for email sign-in, with the minimum length that `src/lib/auth/password.ts` checks
- [ ] New iOS / Android build for the gallery import (`expo-image-picker`, `videoCreationDate` in `modules/video-compress`), voice answers (`expo-speech-recognition`) and Siri / App Shortcuts (`plugins/with-app-shortcuts.js`)
- [ ] Optional: `MIN_APP_VERSION` on the server when a build must no longer be served (bump `version` in app.json for the new build first)
- [ ] Google Cloud: a budget alert on Gemini spend (Phase 16 cost cap)
- [ ] Redeploy the website (Terms, Privacy with retention and voice answers)
- [x] New iOS native build (expo-network, video-compress, expo-notifications) — done on iPhone; Android build still to do
- [x] Local iOS builds with the paid Apple account: `IOS_PUSH=1` and `IOS_DATA_PROTECTION=1` in `.env`; App ID has Push Notifications and Data Protection ("Protected Unless Open")
- [x] Local development settings in `.env`: `IOS_PUSH=1`, `IOS_DATA_PROTECTION=1` (paid Apple account), `API_ORIGIN` (ngrok, for release builds), `OSRM_URL` (public OSRM server, development only)
- [x] `EMAIL_TEST_RECIPIENT` → `chameleonai.contact@gmail.com` (the only address Resend delivers to until a domain is verified); set in `.env`
- [ ] Deploy the backend (EAS Hosting or another host) and set `API_ORIGIN` to it: until then the app only works while `npm start`, `inngest:dev` and ngrok run on the Mac
- [x] Clerk `.env` fix: `CLERK_SECRET_KEY` (`sk_test_…`) and `CLERK_WEBHOOK_SIGNING_SECRET` (`whsec_…`) in place; users synced to Neon
- [ ] Rotate the Neon database password (it was printed once in a terminal log)
- [x] Terms and privacy pages: `EXPO_PUBLIC_TERMS_URL`, `EXPO_PUBLIC_PRIVACY_URL` (the sign-in legal links appear once set)
- [ ] Confirm Morocco's emergency numbers against an official source
- [ ] Inngest: `INNGEST_SIGNING_KEY`, `INNGEST_EVENT_KEY` (production only; local development uses the Dev Server, `INNGEST_DEV=1`)
- [ ] Sentry: org + project slugs and DSNs are set in `.env`; still to do: separate app/server projects or environments, and alerts (Phase 16)
- [x] Clerk: enable Email OTP, Google, Apple
- [x] RevenueCat (Test Store): project, keys in `.env`, products with prices, `premium` entitlement, `default` + `credits` offerings, webhook to the ngrok tunnel
- [ ] RevenueCat (stores): App Store and Google Play apps, platform keys, production webhook (docs/monetization.md checklist)
- [x] Terms and privacy URLs set (`https://chameleonai.pages.dev/terms/`, `/privacy/`)
- [ ] Resend: verified sending domain, then set `RESEND_FROM` (until then only `onboarding@resend.dev` → your Resend account address works). `RESEND_API_KEY` is set
- [x] GitHub repo
- [ ] CodeRabbit app installed
- [x] Expo account + EAS project ID (`@houcine-expo/chameleon-ai-app`, in app.json)
- [x] Push: Firebase project `chameleonai-app` with the Android app `com.houcineexpo.chameleonaiapp` → `google-services.json` in the repo root (committed: it isn't a secret, and EAS builds only see files in git); FCM V1 service-account key uploaded with `npx eas-cli@latest credentials` (Android → Push Notifications); APNs key the same way on iOS (paid Apple account; local builds need `IOS_PUSH=1`); optional `EXPO_ACCESS_TOKEN` if push security is turned on in Expo
- [x] Tunnel for webhooks: ngrok (`https://briery-nocturnal-terina.ngrok-free.dev` → Metro on 8081)
- [ ] Moroccan legal reviewer + native Darija/MSA reviewer
- [ ] Fast access (Phase 13): new native build needed (`npx expo prebuild --clean`, then `npx expo run:ios` / `run:android`, or EAS). iOS: the App Group `group.com.houcine-expo.chameleon-ai-app` and the widget extension `com.houcine-expo.chameleon-ai-app.widgets` are registered by Xcode's automatic signing (team `PTSLRDC539`) or by EAS credentials
