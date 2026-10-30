# Chameleon AI: Incident Guide — v1 Plan

> *Capture the moment. We'll guide you.*
>
> How to use this file: we work through the checklist one task at a time. A task is ticked `[x]` only after you confirm it's done. We don't move to the next task without asking.
>
> Status marks: `[x]` done and confirmed on a device · `[ ] 🔎` built, lint + typecheck clean, waiting for a device check · `[ ]` not started.
>
> **No demo content. A screen, row or button ships only when its frontend and backend both work. No placeholder data, previews, fake states or "coming soon" entries: a feature that depends on something unbuilt waits for that dependency.

**Stack:** Expo SDK 58 (RN 0.88, React 19.3, Expo Router) · npm · Clerk · Neon (Postgres) · Sentry · Inngest · ImageKit · Gemini (paid tier) · OpenAI (emergency-numbers research only) · RevenueCat (Test Store) · Resend · CodeRabbit

---

## Implementation checklist

### Phase 0 — Foundations & setup
- [x] Add `.env` to `.gitignore`
- [x] Create `.env.example` (variable names only), rename `GEMENI_API_KEY` → `GEMINI_API_KEY`
- [ ] Split env vars into client-safe (`EXPO_PUBLIC_*`) and server-only, with a typed, validated env module — server side done (`src/server/env.ts`: names the missing variable, checks key prefixes like `sk_` / `whsec_` / `sk-`, never prints values); app side to do
- [ ] Clean template leftovers (README, `reset-project` script); app name, icons and Bloom splash are done; brand colours are Electric Blue (logo kit), not forest green
- [ ] Folder structure: `src/app` (routes only), `src/components`, `src/lib`, `src/server`, `src/i18n`, `src/db`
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

### Phase 2 — Database (Neon)
- [x] Drizzle ORM + Neon serverless driver setup, migrations in repo (`drizzle/`, `npm run db:generate` / `db:migrate` / `db:studio`)
- [ ] Schema: `users`, `emergency_numbers`, `install_regions` ✅ (applied to Neon) · 🔎 `incidents`, `evidence_items`, `analyses`, `reports` in `drizzle/0002_incident_reports.sql` (run `npm run db:migrate`); follow-up questions live in the report, answers beside it (`reports.answers`), so no `follow_up_questions` table
- [ ] Schema: `procedures` (KB), `usage_periods`, `entitlements`, `push_tokens`, `evidence_access_log`
- [x] Run migrations on Neon (`0000` users, `0001` emergency numbers + install regions); run `npm run db:migrate` on any new database/branch
- [ ] Seed script for KB procedures (placeholder content, marked unverified)

### Phase 3 — Auth (Clerk)
- [x] Clerk Expo SDK: Email OTP + Google + Apple sign-in screen (design/auth-screen-ui.png); Apple first on iOS, Google first on Android, email last; Google/Apple through browser SSO
- [x] Secure token cache; sign-out (Settings → Account); session restore
- [ ] 🔎 Server helper: verify Clerk session token (`src/server/auth.ts`), used by `/api/incidents/analysis`
- [x] Clerk webhook (`user.created` / `user.updated` / `user.deleted`) → Inngest → `users` table in Neon (svix-signed, deduplicated by svix-id, out-of-order safe); local tunnel: ngrok. Misconfigured keys fail loudly (500, Clerk retries) instead of silently rejecting
- [ ] 🔎 "Record first, sign in to analyze" gate: Analyze with AI → sign-in → request sent automatically (no second tap)

### Phase 4 — App shell & first launch
- [x] First launch: Bloom splash → language pick → 2-screen intro → disclaimer sheet (slide to confirm) → Home
- [x] Home: big **Record Incident** button + recent incidents from the device database; native tabs Home · Incidents · Settings
- [x] Permanent **emergency strip** (19 / 177 / 15 / 150 in Morocco, tap to call) on Home and Record; follows the country and the person's own list (Phase 4c)
- [ ] Settings screen: language + appearance (light/dark/system) + region (read-only) + emergency numbers + account (sign in / profile) + version done; Wi-Fi-only video comes with Phase 6
- [x] Profile screen: avatar (Home header, top end), name, email, member since, region (read-only); sign out; delete account (bottom sheet + slide to delete). A failed deletion shows an error toast instead of closing silently
- [x] Feedback toasts (AGENTS.md rule 6): `showToast(message, tone)` pill just above the tab bar; success / error / info; decisions stay dialogs or sheets

### Phase 4c — Region detection & emergency numbers by country
> V1 targets Morocco, but the emergency strip follows the phone's country. Nothing is asked of the person and nothing ever loads: the strip is read synchronously, detection runs in the background.
- [x] Detect the country silently: last-known GPS country (only if location access was already granted, never asked for this) → time zone (IANA → country, generated table) → IP country (EAS/Cloudflare/Vercel/CloudFront header) → locale region. Coordinates never leave the phone; only country codes
- [x] `/api/region`: resolves the country, answers with its numbers in one database read; records each install's country (`install_regions`, via Inngest)
- [x] Reviewed numbers (Morocco: 19 / 177 / 15 / 150) are used as-is, offline, and never replaced by a search
- [x] Other countries: researched once per country by Inngest with OpenAI web search (`gpt-5-mini`): two independent searches, only numbers both agree on are kept, digits only, cited sources required; cached in Neon (`emergency_numbers`), refreshed every 90 days, failed research retried after a day. 112 is shown until then
- [x] Strip shows 1–4 buttons (one per distinct number, e.g. 911 alone, 119 "Ambulance & fire") with the country's flag; disclaimer names the local number (confirmed: 🇺🇸 911 on the simulator)
- [x] Region shown read-only in Settings and Profile: flag + country name (EN/FR/AR names shipped with the app) + "Based on your location / time zone / connection / region setting"
- [x] Western Sahara time zone (`Africa/El_Aaiun`, IANA "EH") is treated as Morocco: Moroccan networks and numbers
- [x] Settings → Emergency numbers: the person's own list per country, on the phone only. Add / edit / delete services (translated label) and personal contacts (own name, e.g. "Mom"); drag ≡ to reorder (screen readers: move up/down actions); the first 4 are the strip; "Restore defaults" (confirm dialog). Max 12 numbers, the last one can't be deleted. Toasts: added / updated / deleted / restored. Inngest events per change, without contacts' names or numbers
- [x] Add / edit a number in a bottom sheet; the number placeholder follows the region (service: the country's main number, e.g. 19 / 911; contact: a real-format mobile number with the calling code, e.g. +212 6 50 12 34 56, via `libphonenumber-js`)
- [x] Personal contacts from the phone's contacts (`expo-contacts`, needs a rebuild): system picker, iOS needs no permission, Android asks for read-only contacts (`WRITE_CONTACTS` blocked); only the picked contact is kept, on the phone; several numbers → choose one
- [ ] Optional: let the person pick the country by hand if detection is wrong (not requested yet)
- [ ] Double-check Morocco's reviewed list against official sources (web searches disagreed on police 19/190 and fire 15/150)

### Phase 4b — First launch: follow-ups
> From the first-launch review. Decided: the logo stays the Latin "Chameleon AI" wordmark in Arabic and Darija too (no Arabic wordmark for v1).
- [x] Inngest event per onboarding action: started, step viewed, language confirmed, disclaimer accepted, completed (anonymous install ID, offline queue)
- [ ] Emergency access during onboarding: a small "Emergency? Call {local number}" action on every onboarding screen (use the region's strip numbers)
- [ ] Record from a quick action before onboarding is finished: record first, show the disclaimer before the draft is saved
- [ ] Disclaimer version bump: existing users see only the new disclaimer sheet, not the whole onboarding
- [ ] At first sign-in, copy the disclaimer acceptance (version + time) to the account (`users.disclaimer_version`, `users.disclaimer_accepted_at`)
- [x] Language picker in Settings, reusing the onboarding picker
- [ ] Legal review of the disclaimer text; native review of the MSA and Darija strings

#### Sign-in rules (proposed, to confirm before Phase 3)
- Record first, sign in to analyze: anything on the phone needs no account; anything that touches the server does.
- The "Sign in to analyze" sheet says why, and analysis starts by itself after sign-in (no second tap). Cancelling keeps the draft untouched.
- After sign-in, upload only the incident being analyzed. Other drafts stay on the phone.
- Offline "Analyze": queue it and run it when back online (the first sign-in itself needs a connection).
- Sign-out and account deletion ask whether to keep or remove local drafts on this phone.
- Sign-in entry points: the Analyze sheet, Settings → Account, the paywall. Apple sign-in on iOS only.

### Phase 5 — Capture & local drafts
- [x] Camera: video (default, 60s free) + photo toggle, flash, flip, timer, permission flow (5 min Pro comes with Phase 11)
- [x] Camera for someone under stress: screen never sleeps while open (a lock ended clips early); haptics on start / stop / photo / saved / failed; clip limit visible (`00:42 / 01:00`, red + buzz in the last 10 s, clear "limit reached, saved" message); pinch to zoom + `1×` reset; scene location saved to a new incident with its first capture (only if location is already allowed, never asked here; not shown on screen); "What to film" tips (button under the flash); last-capture thumbnail + count (tap = Done); low-storage warning. Emergency strip kept
- [x] Voice note (2 min, live waveform, playback) + typed description (500 chars, autosave)
- [ ] 🔎 Incident type picker (6 types + "Not sure" / Other)
- [ ] 🔎 Location (automatic for a fresh incident once allowed, otherwise one tap) + reverse geocoding; recording works if denied
- [x] Local draft storage (expo-file-system + expo-sqlite, versioned migrations), works offline and signed out
- [x] On-device SHA-256 hashing of each file at capture
- [ ] Video compressed to 720p — done on Android (`videoQuality`); iOS records at the camera default, needs a compression step

- [ ] 🔎 "Add details" screen (design/draft-dertails-screen-ui.png): evidence carousel + full-screen viewer, edit/delete evidence, add more from the camera, delete draft
- [ ] 🔎 Data safety: revision per incident, files deleted only after the database commit, orphan-file sweep at launch, voice note saved even when leaving mid-recording
- [ ] 🔎 Inngest incident events: idempotent per record (draft, evidence, deletions), edits debounced per incident (latest revision wins); metadata only, never content or coordinates

### Phase 5b — Evidence privacy & security
- [ ] 🔎 Evidence lock: Face ID / fingerprint / passcode before Add details, the evidence list and the viewer; relocks when the app goes to the background (after any in-progress save); a just-recorded incident opens without unlocking; outcome reported to Inngest
- [ ] 🔎 App switcher privacy: iOS blurs the app when it's not in focus; Android hides evidence screens from recents and screenshots (FLAG_SECURE)
- [ ] 🔎 iOS file protection: `NSFileProtectionCompleteUnlessOpen` app-wide — closed evidence files can't be opened while the phone is locked (applies to files created from this build on)

### Phase 6 — Upload & evidence (ImageKit)
- [ ] 🔎 API route: short-lived ImageKit upload auth (private files, per-user folder) — `POST /api/incidents/analysis` signs a V2 JWT per file that pins folder, name and privacy
- [ ] 🔎 Direct client → ImageKit upload with progress + automatic retry (`File.upload`, 3 attempts, progress on the Analyze button)
- [ ] 🔎 API route: register incident (idempotent by the phone's incident id) + evidence (file ID, size, client hash)
- [ ] 🔎 Server cross-check (path, privacy, size via ImageKit file details: `POST /api/incidents/:id/uploads`). The local copy is kept (evidence stays on the phone)
- [ ] 🔎 Re-hash: every file is SHA-256-checked against the phone's capture hash before it goes to Gemini; a mismatch is not analysed (`integrity_mismatch`)
- [ ] Signed URLs for viewing evidence; thumbnails through ImageKit transformations
- [ ] "Wi-Fi only for video" setting
- [ ] Chain-of-custody events written to `evidence_access_log`

### Phase 7 — Background pipeline (Inngest)
- [x] Inngest client + `/api/inngest` route + local Inngest Dev Server (`npm run inngest:dev`), `/api/events` with a validated event catalog. Functions so far: onboarding, settings, emergency (calls + number edits), incidents, security, auth, users (Clerk sync), analysis request, account deletion, region (research emergency numbers, record install country)
- [ ] 🔎 `incident/analysis.requested` function: steps, retries, idempotency by incident + analysis version (`src/server/analysis/pipeline.ts`)
- [ ] 🔎 Incident status transitions (`uploading` → `queued` → `processing` → `ready` / `failed`; stalled after 20 min). Follow-up questions don't block: the report is ready, answers feed "Update report"
- [ ] 🔎 Status API route (`GET /api/incidents/:id`) + report screen polling every 3 s
- [ ] 🔎 Failure state with retry action in the app (reason shown; evidence untouched)

### Phase 8 — AI analysis (Gemini)
- [ ] 🔎 Gemini client (server only, REST) + structured JSON output schema + backend validation (`src/server/analysis/validate.ts`)
- [ ] 🔎 Media goes ImageKit → Gemini Files API from the Inngest step (signed 10-min URL, never through an API route); Gemini file reference cached 48 h per evidence item
- [ ] 🔎 Analysis prompt: observed vs interpretation vs the person's account, uncertainties, missing information, type reclassification, region-aware reading of local context (danger flag not done)
- [ ] 🔎 Follow-up questions: up to 3 in the report, optional text answers (chips and voice not done)
- [ ] 🔎 Answers → "Update report" (new analysis version with the answers as the person's information)
- [ ] Curated KB injected for the 6 known types (FR canonical → output in user's language)
- [ ] "Other" type: Google Search grounding with citations + "General guidance – not verified" badge
- [ ] 🔎 Token usage tracked per analysis (`analyses.input_tokens` / `output_tokens`); cost not computed yet
- [ ] 🔎 Unit tests: AI output validation, transcription parsing, pipeline, service rules (`npm test`, 36 tests, no paid calls)

### Phase 9 — Report & incident management
- [ ] 🔎 Report screen (`/incident/[id]/report`): summary, category, key moments, timeline, findings, transcripts, the person's account, interpretations, evidence, missing information, limitations, questions. Options, steps and authorities wait for the Guidance step
- [ ] Danger flag moves the emergency strip to the top of the report
- [ ] Incident detail: report + evidence + actions
- [ ] 🔎 Delete incident → Inngest cascade (Neon + ImageKit folder + Gemini files)
- [ ] Delete account → full purge: 🔎 Clerk + Neon done (Face ID / passcode confirmation, Inngest job, idempotent, choice to keep or erase incidents on the phone); 🔎 incidents, ImageKit evidence folder and Gemini files now purged too

### Phase 9b — Guidance (Step 6) and guided actions (Step 7)
> Branch `guidance-and-guided-actions`. Report → "What to do next" → plan. Migration `drizzle/0004_guidance_and_documents.sql` (applied to the dev database).
- [ ] 🔎 Safety first, on the device, no AI: rules read the report in EN/FR/MSA/Darija (injury, weapon, fire, threat, assault; negations ignored) → calm "is anyone hurt?" check or urgent emergency numbers, outside the evidence lock. The AI can add a signal, never remove one
- [ ] 🔎 Jurisdiction = the incident's frozen region (never the language or current position); flagged when only a guess; unknown → no procedures and a "Where did it happen?" country picker; a confirmed country is remembered. No Morocco fallback
- [ ] 🔎 Official sources: generic question per topic and country (no personal data) → OpenAI web search (strict schema) → each claim checked in code: exact passage on the page, official domain of that country (Morocco list + government patterns), numbers present in the passage. Statuses: verified / general / requires confirmation (PDF, conflicting deadlines) / could not verify (folded away) / source unavailable. Pages never reach the AI. Cached 30 days per country, topic, category and language
- [ ] 🔎 Plan: one text-only Gemini call from the report; fixed action catalog (12 types), priorities, dependencies (cycles removed), alternatives, questions; no digits, links or phone numbers in the AI's own words; Inngest job (idempotent per version, one at a time, stall → retry), previous plan kept on failure
- [ ] 🔎 Progress per action type with history (survives refreshed plans): done only by a reviewed document, answered questions, or the person's word ("I've done this", labelled as not checked). Answers carry over to the next plan
- [ ] 🔎 Nearby help: OpenStreetMap (Overpass → Nominatim fallback) or Google Places when `GOOGLE_PLACES_API_KEY` is set; categories limited per action; point rounded to ~100 m, not stored or logged; near me (asked on tap only) / near the incident (on-device location) / somewhere else (geocoded, incident's country first). Straight-line distance only, provider hours never turned into "open now", validated E.164 phones only; Directions/Details open Apple or Google Maps; Call opens the dialer
- [ ] 🔎 Documents: evidence and insurance checklists (no AI; "required" only from a verified official claim); factual statement, timeline, draft complaint (Gemini, validated: every number must be in the report, "observed" needs a real observation, times from the report's timeline, missing details asked not guessed). Edit, save, review, export PDF to the share sheet; never sent anywhere
- [ ] Not done: PDF sources can't be read (shown as "requires confirmation"); travel times (no routing provider); map pin picker for a custom place; credits/Pro gating (Phase 11); push when a plan is ready

### Phase 5c — Encrypted evidence (zero-access storage)
> Branch `encrypted-evidence`. Decided: zero-access storage (AI analysis keeps working) + recovery passphrase. Migrations: device DB v4, server `drizzle/0005_encrypted_evidence.sql` (applied to dev). New server secret `EVIDENCE_GRANT_KEY`.
- [ ] 🔎 CHEV1 format (`src/lib/vault/format.ts`, shared app/server): one random 256-bit key per file, AES-256-GCM in 1 MiB chunks (STREAM: counter + last-chunk flag, header authenticated, file id bound) — no reordering, truncation, swapping or tampering goes unnoticed
- [ ] 🔎 On the device: every capture is fingerprinted (SHA-256 of the original), encrypted into the incident folder, and the camera's readable file deleted; files saved before encryption are encrypted at launch. Master keys in the keychain (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`, never synced); each file key sealed with a master key
- [ ] 🔎 Viewing: decrypted to a private temporary copy for the visit, deleted when evidence relocks (app leaves the foreground) and at launch. Thumbnails, player, voice notes, PDF export read through it
- [ ] 🔎 Download: "Save a copy" in the viewer decrypts on the device and opens the share sheet (Save Video / Files)
- [ ] 🔎 Storage: uploads are the encrypted file (`.chv`); the server refuses unencrypted manifests and checks the encrypted size; incidents sent before encryption are re-sent once per account and their readable copies deleted from ImageKit
- [ ] 🔎 Analysis: the device releases the run's file keys; sealed with the server grant key, bound to incident + version + file, never in queue events or step results; decrypted in memory only, checked against the capture fingerprint, sent to Gemini; keys and Gemini copies deleted when the run ends (ready, failed or crashed) and expired grants swept every 15 min
- [ ] 🔎 Recovery passphrase (Settings → Evidence protection): keyring sealed on the device with Argon2id (19 MiB, 2 passes) + AES-256-GCM, bound to the account; stored opaque on the server; restore on a new device brings back the keys and the incidents (encrypted files downloaded and checked). Account deletion deletes the backup
- [ ] Not done: PDF/Gemini processing still holds a whole file in memory on the server (fine below ~150 MB); Android device check; legal/privacy copy update for the new guarantees

### Phase 10 — Notifications (Expo push + Resend)
- [ ] expo-notifications: permission, token registration → `push_tokens`
- [ ] Push "Report ready" from the pipeline; tapping it opens the report (deep link)
- [ ] Resend: "report ready" email + subscription notices
- [ ] 🔎 Resend: email a report PDF to self or another address (AI report → Share → Send by email). Email built on the server from the stored report, in its language, with the app identity; PDF attached; replies go to the sender; max 10 per person per day (`report_emails`, `drizzle/0003`)

### Phase 11 — Monetization (RevenueCat)
- [ ] RevenueCat SDK with Test Store key; identify user with Clerk ID
- [ ] Paywall from RevenueCat offerings (monthly / yearly), `pro` entitlement
- [ ] RevenueCat webhook → `entitlements` table
- [ ] Server-side quota: 2 analyses/month free, idempotent per incident (`usage_periods`)
- [ ] Pro gates: unlimited analyses, 5-min clips, statement/complaint drafts, PDF export, 10GB
- [ ] Test Store: successful purchase, failed purchase, cancel, restore
- [ ] Unit tests: quota + entitlement logic + webhook handlers

### Phase 12 — Pro features
- [ ] Statement / complaint draft generation (Gemini, from report + KB)
- [ ] 🔎 PDF export (report + evidence list + hashes + timestamps) → native share sheet: AI report → Share → Export PDF. Made on the device (expo-print) with key-moment frames and photos; needs a new dev build (expo-print, expo-sharing, expo-image-manipulator). Not gated to Pro yet (Phase 11)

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
- [ ] (Later) Siri / Google Assistant shortcut; iOS Locked Camera Capture extension (record without unlocking)

### Phase 14 — Observability & hardening
- [ ] Sentry in app (+ source maps), API routes, and Inngest functions — app wrapped and every API route uses `withSentry`; AI calls traced (`withAgentRun`, Gemini + OpenAI); source maps and Inngest middleware to do
- [ ] Track: pipeline step failures, Gemini latency/cost, upload failures, purchase failures
- [ ] Rate limits per user/IP on API routes (`/api/events` and `/api/region` are public; `/api/region` can only trigger research for valid ISO countries, at most once per country per day)
- [ ] Empty states, error states, slow-network states on every screen

### Phase 15 — QA & v1 "done"
- [ ] Manual QA script: capture, offline drafts, upload, RTL in all 4 languages, push, purchases, quick actions/widgets
- [ ] Full end-to-end run locally (dev server + Inngest Dev Server + tunnel), with logs confirming no media passes through API routes
- [ ] Lint + typecheck clean
- [ ] Legal disclaimer + privacy/consent copy reviewed

---

## Spec summary

**Product.** AI incident recording + guidance app for Morocco. Records evidence fast, preserves it with integrity, analyzes it with Gemini, and gives step-by-step next actions grounded in verified Moroccan procedures. It's not a judge, it doesn't assign fault, and it doesn't replace emergency services or lawyers.

**Users.** People in Morocco facing accidents, theft, scams/fraud, harassment, disputes, property damage, or any other incident. Solo build, ~8–10 weeks.

**Platforms.** iOS + Android. The web output is used only for API routes.

**Languages.** EN, FR, MSA, Darija (Arabic-script output, input in Arabic script or Arabizi), all at launch, full RTL.

### In scope (v1)
- One-tap Record: video (default), photo, voice note, text. Works without sign-in, saved locally.
- Permanent emergency strip (Morocco: 19 police, 177 gendarmerie, 15 ambulance, 150 fire). Follows the detected country (numbers researched once per country, 112 until known) and the person's own list (services + personal contacts, per country).
- Fast access to recording from outside the app: app icon quick actions, home screen widgets (record + emergency actions), lock screen / Control Center button, Android Quick Settings tile. All open the Record screen directly.
- GPS + address (asked at first record; optional).
- Clerk sign-in (Email OTP + Google + Apple) required before upload/analysis.
- Auto-upload with retry; local copy kept until the server confirms the SHA-256 hash; optional Wi-Fi-only video.
- Inngest pipeline → one round of 1–3 follow-up cards → report.
- Report: what appears to have happened, confirmed vs assumed facts, evidence, uncertainties, options, steps, authorities.
- Curated KB (FR canonical) for accident, theft, scam/fraud, harassment, dispute, property damage. Any other type → Gemini + Google Search grounding, badged "General guidance – not verified".
- Live progress (polling) + push when ready.
- Freemium: Free = unlimited recording, 2 analyses/month, 60s clips, 500MB. Pro = unlimited analyses, 5-min clips, drafts, PDF export, 10GB.
- PDF export via share sheet + email via Resend; Resend transactional emails.
- Delete incident / account → cascading hard delete.

### Out of scope (v1)
Ongoing chat per incident (v2-ready data model), web app, public share links, data auto-expiry, staging env, E2E suite, lawyer marketplace, authority integrations, guidance for other countries (only the emergency numbers work everywhere).

### Core flows
1. **First launch:** language → intro + disclaimer → Home. No sign-in wall.
2. **Record:** camera → optional voice/text → type → local draft. Can also start straight from a quick action, widget, or lock screen / Control Center button, skipping Home.
3. **Analyze:** sign in if needed → quota check → upload → verify → pipeline → follow-ups → report → push.
4. **Act:** steps, authorities, (Pro) drafts → PDF / email.
5. **Manage:** list → detail → delete.
6. **Paywall:** on the 3rd analysis of the month or a Pro feature. Never blocks recording or emergency numbers.

### Data model (Neon)
- `users` (built): clerk_user_id (PK), email, email_verified, first_name, last_name, image_url, clerk_created_at, clerk_updated_at, created_at, updated_at
- `incidents`: id, user_id, client_id (unique per user), type, status, title, occurred_at, lat/lng, address, city, locale, danger_flag, timestamps
- `evidence_items`: id, incident_id, kind, imagekit_file_id, path, mime, size, duration, sha256_client, sha256_server, gemini_file_ref, captured_at, device metadata, upload_status
- `analyses`: id, incident_id, version, model, status, output JSON, kb_procedure_ids, grounding_sources, is_verified_guidance, tokens/cost
- `follow_up_questions`: id, analysis_id, question, options, answer, answered_at
- `reports`: id, incident_id, analysis_id, locale, content JSON, drafts, pdf_file_id
- `procedures`: id, incident_type, title, steps (FR), authorities, source_urls, last_verified_at, verified_by, version
- `usage_periods`: user_id + month (unique), analyses_used
- `entitlements`: user_id, is_pro, expires_at, last_rc_event_id
- `push_tokens`: user_id, expo_token, platform
- `evidence_access_log`: chain-of-custody events
- `emergency_numbers` (built): country_code (PK), status, numbers JSON, sources, model, researched_at, attempted_at
- `install_regions` (built): install_id (PK), country_code, source, ip_country_code, detected_at

### Architecture
- **App:** Expo Router screens in `src/app/`. Other code lives outside it. Drafts stay on the device until synced.
- **Backend:** Expo Router API routes, served locally by the Expo dev server for now. Code stays host-agnostic; production hosting is decided later. Clerk token verified on every request.
- **Local stack:** Expo dev server + Inngest Dev Server + dev build + tunnel for webhooks + Neon dev branch.
- **Uploads:** compress to 720p + hash on the device → ImageKit auth from an API route → direct upload to ImageKit (private) → register metadata. Media never passes through our API routes.
- **Gemini media:** a signed ImageKit URL lets Gemini fetch the file directly. Fallback: a server-opened Files API resumable session that the client uploads to. Each piece of evidence is sent to Gemini once; the file reference is cached.
- **Integrity:** client hash at capture; server metadata cross-check; one streaming re-hash in the background, off the critical path.
- **Inngest:** analysis pipeline, answers → report, delete cascades, PDF generation, emergency-numbers research. Retries + idempotency.
- **On the phone only:** incident drafts and evidence, the person's emergency numbers (per country), the region cache. Never sent: coordinates, street address, contacts. The description, city name and evidence are sent only for the incident the person asks to analyse (never in events).
- **Webhooks:** Clerk, RevenueCat. Quota enforced server-side.
- **Sentry:** app + API + Inngest. **CodeRabbit:** PR reviews.

---

## Assumptions
1. Permanent emergency strip; AI-detected danger moves it to the top of the report.
2. Drizzle ORM + Neon serverless driver.
3. Local drafts in the app sandbox (expo-file-system + expo-sqlite), with OS-level encryption.
4. expo-localization + i18next; switching LTR ↔ RTL applies live (Expo Router `LocaleProvider` + root `direction`), no reload.
4b. Evidence stays in the phone's iCloud / Google backup (decided: losing evidence is worse than a copy in the user's own backup).
5. Video compressed to 720p.
6. Pro pricing / product IDs decided later; paywall driven by RevenueCat offerings.
7. Free-tier limits kept in server config, so they can be tuned without a release.
8. The incident type chosen by the user is a hint; the AI may suggest a different one.
9. Polling (~3s), no websockets.
10. Local development first; prod instances and EAS profiles set up when hosting is decided.
11. Unit tests for AI parsing, quota/entitlements, webhooks; plus a manual QA script.
12. Account deletion purges everything (no legal-hold requirement).
13. Emergency numbers follow where the phone physically is (GPS → time zone → IP → region setting), not the VPN or the account. Morocco's list is reviewed by us and never replaced by a web search.

## Open risks / unknowns
1. **Production hosting deferred.** Because media never passes through the API, host limits matter less. Still to verify: Gemini's signed-URL media limits (fallback: direct client → Files API upload).
2. **ImageKit for video:** private files/signed URLs for video and audio, plan costs, untransformed originals.
3. **Legal accuracy:** the KB needs a Moroccan legal reviewer; disclaimers and terms need review.
4. **Darija quality + RTL QA** need a native reviewer.
5. **Privacy:** Law 09-08 / CNDP declaration, third parties filmed in evidence, cross-border transfer, store privacy labels.
6. **Gemini cost** for video + grounding. Track per analysis and set a spend alert.
7. **Abuse:** free-tier farming, uploads of non-incident content. Rate limits needed.
8. **Store review:** "legal advice" sensitivity, recording-consent wording.
9. **Timeline:** 4 languages + RTL + PDF + grounding in 8–10 weeks solo is tight.

## Setup needed from you
- [x] OpenAI: `OPENAI_API_KEY` (emergency-numbers research only)
- [ ] Gemini: set `GEMINI_API_KEY` (renamed, still empty) and enable billing on the Gemini project
- [x] Clerk `.env` fix: `CLERK_SECRET_KEY` (`sk_test_…`) and `CLERK_WEBHOOK_SIGNING_SECRET` (`whsec_…`) in place; users synced to Neon
- [ ] Rotate the Neon database password (it was printed once in a terminal log)
- [ ] Terms and privacy pages: `EXPO_PUBLIC_TERMS_URL`, `EXPO_PUBLIC_PRIVACY_URL` (the sign-in legal links appear once set)
- [ ] Confirm Morocco's emergency numbers against an official source
- [ ] Inngest: `INNGEST_SIGNING_KEY`, `INNGEST_EVENT_KEY` (production only; local development uses the Dev Server, `INNGEST_DEV=1`)
- [ ] Sentry: org + project slugs (ideally separate app/server DSNs)
- [x] Clerk: enable Email OTP, Google, Apple
- [ ] RevenueCat: Test Store products, `pro` entitlement, offering
- [ ] Resend: verified sending domain, then set `RESEND_FROM` (until then only `onboarding@resend.dev` → your Resend account address works). `RESEND_API_KEY` is set
- [x] GitHub repo
- [ ] CodeRabbit app installed
- [ ] Expo account + EAS project ID (needed for push tokens)
- [x] Tunnel for webhooks: ngrok (`https://briery-nocturnal-terina.ngrok-free.dev` → Metro on 8081)
- [ ] Moroccan legal reviewer + native Darija/MSA reviewer
- [ ] Fast access (Phase 13): new native build needed (`npx expo prebuild --clean`, then `npx expo run:ios` / `run:android`, or EAS). iOS: the App Group `group.com.houcine-expo.chameleon-ai-app` and the widget extension `com.houcine-expo.chameleon-ai-app.widgets` are registered by Xcode's automatic signing (team `PTSLRDC539`) or by EAS credentials
