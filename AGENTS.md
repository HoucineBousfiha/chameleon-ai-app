This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

**Chameleon AI: Incident Guide** — an AI incident recording + guidance app for Morocco. See [PLAN.md](PLAN.md) for the full spec and the implementation checklist.

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | Expo SDK 58 (React Native 0.88, React 19.3, React Compiler enabled), TypeScript |
| Navigation | Expo Router (typed routes), routes in `src/app/` |
| Styling | NativeWind v4 + Tailwind CSS v3 (`src/global.css`, `tailwind.config.js`), Prettier with `prettier-plugin-tailwindcss` |
| UI / native | `@expo/ui`, expo-image, expo-symbols, expo-glass-effect, Reanimated 4, Gesture Handler |
| i18n | expo-localization + i18next — EN / FR / MSA (Modern Standard Arabic) / Darija (Arabic script), full RTL |
| Auth | Clerk (`@clerk/expo`) — Email OTP, Google, Apple |
| Database | Neon (serverless Postgres) + Drizzle ORM |
| Backend | Expo Router API routes (host-agnostic) |
| Background jobs | Inngest |
| Media storage & images | ImageKit |
| AI | Google Gemini (paid tier, server only) |
| Payments | RevenueCat (Test Store for now) |
| Email | Resend |
| Push | expo-notifications |
| Local storage | expo-file-system + expo-sqlite (offline drafts) |
| Monitoring | Sentry (app, API routes, Inngest) |
| Builds | EAS Build / Submit / Update, development builds (expo-dev-client) |
| Code review | CodeRabbit on GitHub PRs |
| Package manager | npm (`package-lock.json`) |

## Mandatory rules for every feature

These apply to every screen, component, and feature you build. A task is not done until all of them are respected.

### 1. Appearance: light, dark, and system mode

The app will get an Appearance setting (Light / Dark / System). Every screen and component must look correct in all three.

- Never hardcode colors. Use theme tokens defined in `tailwind.config.js` / `src/global.css`, and give every color a `dark:` variant (or a token that switches automatically).
- System mode follows the device setting (`userInterfaceStyle: "automatic"` in `app.json`). Do not lock a screen to one scheme.
- Status bar, navigation headers, modals, icons, images, and illustrations must adapt too (use a dark-mode variant of an image when the light one doesn't work on a dark background).

### 2. Translation: all four languages, with RTL

The app will get a language picker in Settings. Every screen must be fully translatable into **English, French, MSA, and Darija (Arabic script)**.

- No hardcoded user-facing strings. Every text — labels, buttons, placeholders, errors, empty states, alerts, accessibility labels — goes through i18next (`t('...')`).
- When you add a key, add it to **all four** locale files in `src/i18n/` in the same change. Never leave a language missing.
- Arabic and Darija are RTL. Use logical layout (`start`/`end`, `ms-`/`me-`, `ps-`/`pe-`, `text-start`) instead of `left`/`right`, and mirror direction-dependent icons (arrows, chevrons).
- Format dates, numbers, and currency with the current locale, never manually.
- Say **device**, never "phone", for the hardware the app runs on (EN "device", FR "appareil", MSA "الجهاز", Darija "الجهاز"): "saved on this device", "your device’s time zone". "Phone" stays only for telephony: phone numbers and making calls.

### 3. Never run the app yourself

Do not start the app: no `npx expo start`, `expo run:ios|android`, opening simulators/emulators, or `eas build`. The user runs it. If you need something from the running app (a screenshot, logs, behavior on the emulator), ask the user for it. Lint and typecheck are still required before declaring a task done.

### 4. Designs in `design/` are UI inspiration — iterate until it matches

UI inspiration designs live in the [design/](design/) folder. When asked to implement a screen from a design:

- Study the design closely (layout, spacing, typography, colors, radii, icons, states) and build the screen.
- Then loop: ask the user for a screenshot of the screen running on their device/emulator (rule 3), compare it against the design, list the differences, fix them, and repeat until the screen matches or closely matches the design.
- The design still has to respect rules 1 and 2. If it only shows one theme or language, derive the other theme and the RTL layout in the same style.

### 5. Images go to ImageKit automatically

Any image used in the app UI — backgrounds, logos, illustrations, onboarding art, placeholders — is uploaded to ImageKit without asking the user first.

- Upload with the ImageKit upload API using the keys in `.env` (`IMAGEKIT_PRIVATE_KEY`, server-side/CLI only — never ship it in the app). Put app assets in an `/app-assets/` folder in the ImageKit media library, separate from the private user-evidence folders.
- In the app, load them with `expo-image` from `EXPO_PUBLIC_IMAGEKIT_URL_ENDPOINT`, using ImageKit transformations (width, format, quality) for the right size per device.
- Exception: files that native config needs locally (app icon, adaptive icons, splash image, favicon referenced in `app.json`) stay in `assets/`.

### 6. Feedback: decide toast, dialog, or nothing for every action

For each user action a feature adds, decide how its outcome is reported, and say which in the task summary. The app has a toast system: `showToast(message, tone)` from `src/lib/toast.ts` (tones `success`, `error`, `info`), rendered once by `<ToastHost />` in the root layout. A toast is a small pill just above the native tab bar that disappears by itself; keep its message to one short, translated line.

| Situation | Use | Examples |
| --- | --- | --- |
| A **main action** completed and its result isn't already obvious on screen | `success` toast | signed in / out, draft saved (once when leaving after changes), draft or evidence deleted, analysis requested, account deleted |
| A failure the person can only retry (nothing to choose) | `error` toast | save failed, request failed, location unavailable |
| A gentle "not yet" that needs no decision | `info` toast | "Add a photo, video or voice note first" |
| The person must **decide** (confirm, cancel, or pick an option) | Native dialog (`Alert.alert` with buttons) or a bottom sheet for big decisions | delete confirmations, "Open Settings" after a denied permission, the delete-account sheet |
| The result is already visible, or it's a background detail | Nothing | every autosave keystroke, toggling a switch, changing a tab, navigation, the language/appearance changing in front of you |

Rules of thumb:

- One toast per action, never one per keystroke or per background retry.
- Don't toast what the screen already shows (a button turning into "Analysis requested" plus the same toast is fine; a toast for opening a screen is not).
- Never put a decision in a toast, and never use a dialog just to say "done".
- Every toast message goes through i18next in all four languages (rule 2).

### 7. Loading: skeletons, never spinners

The app never shows a spinner (`ActivityIndicator` or any spinning loader). Waiting looks like the content that's coming.

- **Data loading** (a screen, list, card, or thumbnail waiting for data, local or remote): render a skeleton with the same layout as the loaded content — same sizes, radii, spacing and number of items — so nothing jumps when the data arrives. Build it from `Skeleton`, `SkeletonText` and `SkeletonScreen` in `src/components/ui/skeleton.tsx`. Keep a feature's skeleton next to the component it imitates (e.g. `IncidentRowSkeleton` in `incident-row.tsx`, `ReportSkeleton`, `IncidentDetailsSkeleton`).
- **Action in progress** (a button or row whose action is running): keep its label and icon in place, disable it, set `accessibilityState={{ busy: true }}`, and wrap the content in `<Pulse active>`. Never swap the label for a spinner.
- **Long multi-step work** (e.g. upload → verify → analyze): show the real steps and their state, like `AnalyzingView`. Only steps that reflect actual progress, never fake ones.
- Wrap every skeleton layout in `SkeletonScreen`, so screen readers hear "Loading" once instead of every block.
- Skeletons use theme tokens (`bg-control dark:bg-control-dark`), so they work in light and dark mode (rule 1), and the pulse stops under Reduce Motion.
- Don't show skeletons for data that's already in memory, and never show an empty state while data is still loading.
- When you add a screen or a component that loads data, its skeleton is part of the same change.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

`npx expo start` starts the dev server — the user runs it, not you (rule 3).

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples. Builds are started by the user (rule 3).
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development` (the user runs these — tell them a new build is needed).
- No visible scroll bars: every `ScrollView`, `FlatList` and other scrollable list gets `showsVerticalScrollIndicator={false}` and `showsHorizontalScrollIndicator={false}` (native feel, no web look).
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
