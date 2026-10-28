# Chameleon AI: Incident Guide — v1 Plan

> *Capture the moment. We'll guide you.*
>
> How to use this file: we work through the checklist one task at a time. A task is ticked `[x]` only after you confirm it's done. We don't move to the next task without asking.
>
> Status marks: `[x]` done and confirmed on a device · `[ ] 🔎` built, lint + typecheck clean, waiting for a device check · `[ ]` not started.
>
> **No demo content. A screen, row or button ships only when its frontend and backend both work. No placeholder data, previews, fake states or "coming soon" entries: a feature that depends on something unbuilt waits for that dependency.

**Stack:** Expo SDK 58 (RN 0.88, React 19.3, Expo Router) · npm · Clerk · Neon (Postgres) · Sentry · Inngest · ImageKit · Gemini (paid tier) · RevenueCat (Test Store) · Resend · CodeRabbit

---

## Implementation checklist

### Phase 0 — Foundations & setup
- [x] Add `.env` to `.gitignore`
- [ ] Create `.env.example` (variable names only), rename `GEMENI_API_KEY` → `GEMINI_API_KEY`
- [ ] Split env vars into client-safe (`EXPO_PUBLIC_*`) and server-only, with a typed, validated env module
- [ ] Clean template leftovers (README, `reset-project` script); app name, icons and Bloom splash are done; brand colours are Electric Blue (logo kit), not forest green
- [ ] Folder structure: `src/app` (routes only), `src/components`, `src/lib`, `src/server`, `src/i18n`, `src/db`
- [x] Theme tokens (colors, typography, spacing) + base UI components — brand palette with light/dark tokens, Plus Jakarta Sans + IBM Plex Sans Arabic, AppText, PrimaryButton, icons, ScreenHeader
- [x] Lint + typecheck scripts pass (`npx expo lint`, `npx tsc --noEmit`, `npm run typecheck`)
- [ ] Create GitHub repo, push, install CodeRabbit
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
- [ ] Schema: `users` ✅ (applied to Neon) · `incidents`, `evidence_items`, `analyses`, `follow_up_questions`, `reports` to come
- [ ] Schema: `procedures` (KB), `usage_periods`, `entitlements`, `push_tokens`, `evidence_access_log`
- [ ] Run migrations on the Neon dev branch
- [ ] Seed script for KB procedures (placeholder content, marked unverified)

### Phase 3 — Auth (Clerk)
- [ ] 🔎 Clerk Expo SDK: Email OTP + Google + Apple sign-in screen (design/auth-screen-ui.png); Apple first on iOS, Google first on Android, email last; Google/Apple through browser SSO
- [ ] 🔎 Secure token cache; sign-out (Settings → Account); session restore
- [ ] 🔎 Server helper: verify Clerk session token (`src/server/auth.ts`), used by `/api/incidents/analysis`
- [ ] 🔎 Clerk webhook (`user.created` / `user.updated` / `user.deleted`) → Inngest → `users` table in Neon (svix-signed, deduplicated by svix-id, out-of-order safe); local tunnel: ngrok
- [ ] 🔎 "Record first, sign in to analyze" gate: Analyze with AI → sign-in → request sent automatically (no second tap)

### Phase 4 — App shell & first launch
- [x] First launch: Bloom splash → language pick → 2-screen intro → disclaimer sheet (slide to confirm) → Home
- [x] Home: big **Record Incident** button + recent incidents from the device database; native tabs Home · Incidents · Settings
- [x] Permanent **emergency strip** (19 / 177 / 15 / 150 in Morocco, tap to call) on Home and Record; other countries: Phase 4c
- [ ] Settings screen: language + appearance (light/dark/system) + version + account (sign in / profile) done; Wi-Fi-only video comes with Phase 6
- [ ] 🔎 Profile screen: avatar (Home header, top end), name, email, member since; sign out; delete account

### Phase 4c — Region detection & emergency numbers by country
> V1 targets Morocco, but the emergency strip follows the phone's country. Nothing is asked of the person and nothing ever loads: the strip is read synchronously, detection runs in the background.
- [ ] 🔎 Detect the country silently: last-known GPS country (only if location access was already granted, never asked for this) → time zone (IANA → country, generated table) → IP country (EAS/Cloudflare/Vercel/CloudFront header) → locale region. Coordinates never leave the phone; only country codes
- [ ] 🔎 `/api/region`: resolves the country, answers with its numbers in one database read; records each install's country (`install_regions`, via Inngest)
- [ ] 🔎 Reviewed numbers (Morocco: 19 / 177 / 15 / 150) are used as-is, offline, and never replaced by a search
- [ ] 🔎 Other countries: researched once per country by Inngest with OpenAI web search (`gpt-5-mini`): two independent searches, only numbers both agree on are kept, digits only, cited sources required; cached in Neon (`emergency_numbers`), refreshed every 90 days, failed research retried after a day. 112 is shown until then
- [ ] 🔎 Strip shows 1–4 buttons (one per distinct number, e.g. 911 alone, 119 "Ambulance & fire") with the country's flag; disclaimer names the local number
- [ ] 🔎 Settings → Emergency numbers: the person's own list per country, on the phone only. Add / edit / delete services (translated label) and personal contacts (own name, e.g. "Mom"); drag ≡ to reorder (screen readers: move up/down actions); the first 4 are the strip; "Restore defaults" (confirm dialog). Personal contacts can be filled from the phone's contacts (system picker: iOS needs no permission, Android asks for read-only contacts; only the picked contact is kept, on the phone; several numbers → choose one). Max 12 numbers, the last one can't be deleted. Toasts: added / updated / deleted / restored. Inngest events per change, without contacts' names or numbers
- [ ] Double-check Morocco's reviewed list against official sources (web searches disagreed on police 19/190 and fire 15/150)

### Phase 4b — First launch: follow-ups
> From the first-launch review. Decided: the logo stays the Latin "Chameleon AI" wordmark in Arabic and Darija too (no Arabic wordmark for v1).
- [x] Inngest event per onboarding action: started, step viewed, language confirmed, disclaimer accepted, completed (anonymous install ID, offline queue)
- [ ] Emergency access during onboarding: a small "Emergency? Call 19" action on every onboarding screen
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
- [ ] 🔎 Voice note (2 min, live waveform, playback) + typed description (500 chars, autosave)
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
- [ ] API route: short-lived ImageKit upload auth (private files, per-user folder)
- [ ] Direct client → ImageKit upload with progress + automatic retry
- [ ] API route: register incident (idempotent by `client_id`) + evidence (file ID, size, client hash)
- [ ] Server cross-check (size, MIME, ImageKit metadata); delete local copy only after confirmation
- [ ] Inngest background job: streaming re-hash (photos/audio right away, video before PDF export)
- [ ] Signed URLs for viewing evidence; thumbnails through ImageKit transformations
- [ ] "Wi-Fi only for video" setting
- [ ] Chain-of-custody events written to `evidence_access_log`

### Phase 7 — Background pipeline (Inngest)
- [x] Inngest client + `/api/inngest` route + local Inngest Dev Server (`npm run inngest:dev`), `/api/events` with a validated event catalog
- [ ] `incident/submitted` function: steps, retries, idempotency by incident ID
- [ ] Incident status transitions (`uploading` → `processing` → `needs_input` → `ready` / `failed`)
- [ ] Status API route + progress screen (polling ~3s, step labels)
- [ ] Failure state with retry action in the app

### Phase 8 — AI analysis (Gemini)
- [ ] Gemini client (server only) + structured JSON output schemas + validation
- [ ] Media sent to Gemini without passing through our server (signed URL or direct client upload); Gemini file reference cached
- [ ] Analysis prompt: confirmed vs assumed facts, uncertainties, danger flag, type reclassification
- [ ] Follow-up questions: up to 3 cards, one round, quick-reply chips + text/voice + Skip
- [ ] `incident/answers.submitted` → report generation
- [ ] Curated KB injected for the 6 known types (FR canonical → output in user's language)
- [ ] "Other" type: Google Search grounding with citations + "General guidance – not verified" badge
- [ ] Token usage + cost tracked per analysis
- [ ] Unit tests: AI output parsing/validation

### Phase 9 — Report & incident management
- [ ] Report screen: summary, facts, evidence list, uncertainties, options, steps, authorities
- [ ] Danger flag moves the emergency strip to the top of the report
- [ ] Incident detail: report + evidence + actions
- [ ] Delete incident → Inngest cascade (Neon + ImageKit)
- [ ] Delete account → full purge: 🔎 Clerk + Neon done (Face ID / passcode confirmation, Inngest job, idempotent, choice to keep or erase incidents on the phone); ImageKit + incidents join with Phases 6 and 9

### Phase 10 — Notifications (Expo push + Resend)
- [ ] expo-notifications: permission, token registration → `push_tokens`
- [ ] Push "Report ready" from the pipeline; tapping it opens the report (deep link)
- [ ] Resend: "report ready" email + subscription notices
- [ ] Resend: email a report/PDF to self or another address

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
- [ ] PDF export (report + evidence list + hashes + timestamps) → native share sheet

### Phase 13 — Fast access to recording (outside the app)
> Incidents happen without warning. Opening the app → Home → Record → start is too slow, so the user needs a way to start recording directly. Details (exact actions, platforms, native setup) will be defined when we reach this phase.
- [ ] Deep link that opens the Record screen directly, ready to capture (shared by every entry point below)
- [ ] App icon quick actions (long-press the icon): Record video, Take photo, Voice note, Emergency call
- [ ] Home screen widgets: Record button + emergency actions (tap-to-call)
- [ ] Lock screen widget / Control Center button (iOS) and Quick Settings tile (Android) to start recording fast
- [ ] (Optional) Siri / Google Assistant shortcut and iOS Action Button support

### Phase 14 — Observability & hardening
- [ ] Sentry in app (+ source maps), API routes, and Inngest functions
- [ ] Track: pipeline step failures, Gemini latency/cost, upload failures, purchase failures
- [ ] Rate limits per user/IP on API routes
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
- Permanent emergency strip (19 police, 177 gendarmerie, 15 ambulance, 150 fire).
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
Ongoing chat per incident (v2-ready data model), web app, public share links, data auto-expiry, staging env, E2E suite, lawyer marketplace, authority integrations, other countries.

### Core flows
1. **First launch:** language → intro + disclaimer → Home. No sign-in wall.
2. **Record:** camera → optional voice/text → type → local draft. Can also start straight from a quick action, widget, or lock screen / Control Center button, skipping Home.
3. **Analyze:** sign in if needed → quota check → upload → verify → pipeline → follow-ups → report → push.
4. **Act:** steps, authorities, (Pro) drafts → PDF / email.
5. **Manage:** list → detail → delete.
6. **Paywall:** on the 3rd analysis of the month or a Pro feature. Never blocks recording or emergency numbers.

### Data model (Neon)
- `users`: clerk_user_id (PK), email, locale, created_at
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
- `emergency_numbers`: country_code (PK), status, numbers JSON, sources, model, researched_at, attempted_at
- `install_regions`: install_id (PK), country_code, source, ip_country_code, detected_at

### Architecture
- **App:** Expo Router screens in `src/app/`. Other code lives outside it. Drafts stay on the device until synced.
- **Backend:** Expo Router API routes, served locally by the Expo dev server for now. Code stays host-agnostic; production hosting is decided later. Clerk token verified on every request.
- **Local stack:** Expo dev server + Inngest Dev Server + dev build + tunnel for webhooks + Neon dev branch.
- **Uploads:** compress to 720p + hash on the device → ImageKit auth from an API route → direct upload to ImageKit (private) → register metadata. Media never passes through our API routes.
- **Gemini media:** a signed ImageKit URL lets Gemini fetch the file directly. Fallback: a server-opened Files API resumable session that the client uploads to. Each piece of evidence is sent to Gemini once; the file reference is cached.
- **Integrity:** client hash at capture; server metadata cross-check; one streaming re-hash in the background, off the critical path.
- **Inngest:** analysis pipeline, answers → report, delete cascades, PDF generation. Retries + idempotency.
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
- [ ] Rename `GEMENI_API_KEY` → `GEMINI_API_KEY` and enable billing on the Gemini project
- [ ] Inngest: `INNGEST_SIGNING_KEY`, `INNGEST_EVENT_KEY`
- [ ] Sentry: org + project slugs (ideally separate app/server DSNs)
- [ ] Clerk: enable Email OTP, Google, Apple (Apple Developer account)
- [ ] RevenueCat: Test Store products, `pro` entitlement, offering
- [ ] Resend: verified sending domain
- [ ] GitHub repo + CodeRabbit app installed
- [ ] Expo account + EAS project ID (needed for push tokens)
- [ ] Tunnel option (Expo `--tunnel` or ngrok) for webhooks
- [ ] Moroccan legal reviewer + native Darija/MSA reviewer
