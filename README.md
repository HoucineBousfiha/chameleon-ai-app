<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/readme/logo-dark.svg">
  <img src=".github/readme/logo-light.svg" alt="Chameleon AI" width="360">
</picture>

### Incident Guide

**Capture the moment. We'll guide you.**

Record an incident in one tap, get a clear AI report of what happened,<br>
and know exactly what to do next: checked against official sources for the country it happened in.

<br>

[![Expo SDK 58](https://img.shields.io/badge/Expo-SDK%2058-000020?style=for-the-badge&logo=expo&logoColor=white)](https://docs.expo.dev/versions/v58.0.0/)
[![React Native 0.88](https://img.shields.io/badge/React%20Native-0.88-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://reactnative.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Gemini](https://img.shields.io/badge/AI-Google%20Gemini-0246F1?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev)

![iOS](https://img.shields.io/badge/iOS-000000?style=flat-square&logo=apple&logoColor=white)
![Android](https://img.shields.io/badge/Android-3DDC84?style=flat-square&logo=android&logoColor=white)
![Languages](https://img.shields.io/badge/EN%20·%20FR%20·%20العربية%20·%20الدارجة-0246F1?style=flat-square)
![RTL](https://img.shields.io/badge/RTL-ready-0246F1?style=flat-square)
![Light & dark](https://img.shields.io/badge/light%20%26%20dark-mode-1f2937?style=flat-square)

<br>

<img src=".github/readme/overview-en.jpg" alt="Chameleon AI: capture, understand, act, get it done, private by design" width="100%">

</div>

<br>

## Contents

- [Why Chameleon AI](#why-chameleon-ai)
- [See it in action](#see-it-in-action)
- [How it works](#how-it-works)
- [Features](#features)
- [Private by design](#private-by-design)
- [Architecture](#architecture)
- [Tech stack](#tech-stack)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Made for Morocco, in four languages](#made-for-morocco-in-four-languages)

<br>

## Why Chameleon AI

A car accident, a theft, a scam, harassment, a dispute: when something happens, people are shaken, the evidence is scattered across a camera roll, and nobody knows which office to go to or what to write.

Chameleon AI turns those first minutes into a guided path:

> [!TIP]
> **Record** it as it happens → **Understand** it with an AI report that keeps facts apart from guesses → **Act** on a step-by-step plan built from official sources → **Get it done** with paperwork drafted from your own evidence and help nearby.

It works offline, works signed out, and your evidence stays encrypted on your device until you choose to analyze it.

<br>

## See it in action

<table>
  <tr>
    <td width="34%" align="center" valign="middle">
      <a href=".github/readme/promo.mp4">
        <img src=".github/readme/promo.gif" alt="Chameleon AI 30-second promo" width="260">
      </a>
      <br>
      <sub>▶ <a href=".github/readme/promo.mp4">Watch the 30 s promo with sound</a></sub>
    </td>
    <td valign="middle">
      <h3>From "something happened" to "here's what to do" in minutes</h3>
      <p>
        <b>1 · Capture:</b> video, photo or voice in one tap. Time, place and a digital fingerprint are sealed in at capture.<br><br>
        <b>2 · Understand:</b> the AI walks through your evidence moment by moment and labels what it <i>observed</i>, what was <i>said</i>, and what is only a <i>possible explanation</i>.<br><br>
        <b>3 · Act:</b> a plan for your situation, each step checked against official sources for the country where it happened.<br><br>
        <b>4 · Get it done:</b> a factual statement, timeline and draft complaint as a PDF, plus the nearest police station or hospital one tap away.
      </p>
    </td>
  </tr>
</table>

<br>

## How it works

<table>
  <tr>
    <td align="center" width="33%"><img src=".github/readme/screens/en/02-capture.jpg" alt="Capture" width="240"></td>
    <td align="center" width="33%"><img src=".github/readme/screens/en/03-report.jpg" alt="AI report" width="240"></td>
    <td align="center" width="33%"><img src=".github/readme/screens/en/04-next-steps.jpg" alt="Next steps" width="240"></td>
  </tr>
  <tr>
    <td align="center"><b>Turn the moment into proof</b><br><sub>Camera ready in a tap, even from a widget or the Lock Screen</sub></td>
    <td align="center"><b>A clear report, in minutes</b><br><sub>Key moments, findings, transcripts, uncertainties</sub></td>
    <td align="center"><b>Know exactly what to do next</b><br><sub>A plan checked against official sources</sub></td>
  </tr>
  <tr>
    <td align="center"><img src=".github/readme/screens/en/05-documents-help.jpg" alt="Documents and nearby help" width="240"></td>
    <td align="center"><img src=".github/readme/screens/en/06-privacy.jpg" alt="Privacy" width="240"></td>
    <td align="center"><img src=".github/readme/screens/en/01-guide.jpg" alt="Home" width="240"></td>
  </tr>
  <tr>
    <td align="center"><b>Paperwork ready, help nearby</b><br><sub>Statement, complaint draft, checklists, map</sub></td>
    <td align="center"><b>Your evidence stays yours</b><br><sub>Encrypted on the device, chain of custody</sub></td>
    <td align="center"><b>Something happened? We'll guide you.</b><br><sub>One big Record button, emergency numbers always visible</sub></td>
  </tr>
</table>

<br>

## Features

<table>
  <tr>
    <td width="50%" valign="top">

#### 🎥 Capture
- Video (default), photo and voice notes with a live waveform, plus a typed description
- Built for someone under stress: the screen never sleeps, haptics on every step, a visible clip limit
- Local drafts in SQLite: **works offline and signed out**
- SHA-256 fingerprint of every file at the moment of capture

    </td>
    <td width="50%" valign="top">

#### 🧠 AI report
- Gemini analysis with a strict JSON schema, validated on the server
- Separates **observed** facts, the person's **account** and **interpretations**, with confidence levels
- Key moments with timestamps, transcripts, missing information and limitations
- Up to 3 follow-up questions; answers produce an updated report version

    </td>
  </tr>
  <tr>
    <td valign="top">

#### 🧭 Guidance & next steps
- **Safety first, on the device, no AI**: injury, weapon, fire or threat in any of the 4 languages brings up the emergency numbers
- Jurisdiction comes from where it happened, not the app language
- Official sources researched live for every plan (Google Search grounding + URL context), each claim checked against its page or PDF
- Progress tracked per action, never claiming an official matter is settled

    </td>
    <td valign="top">

#### 📄 Documents & nearby help
- Factual statement, timeline and draft complaint: every number must come from the evidence
- Evidence and insurance checklists
- Nearby police, hospitals and offices via OpenStreetMap or Google Places, location rounded to ~100 m and never stored
- PDF export and share sheet

    </td>
  </tr>
  <tr>
    <td valign="top">

#### ⚡ Fast access outside the app
- App icon quick actions: Record video, Take photo, Call
- iOS widgets, Lock Screen widgets and Control Center / Action button controls (iOS 18+)
- Android home screen widgets and Quick Settings tiles
- Call an emergency number straight from a widget, without opening the app

    </td>
    <td valign="top">

#### 🚨 Emergency numbers by country
- Morocco's reviewed numbers (19 · 177 · 15 · 150) built in, offline
- Country detected quietly (GPS if already allowed → time zone → IP)
- Other countries researched by two independent web searches; only numbers both agree on are kept
- Your own list: add services and personal contacts, drag to reorder

    </td>
  </tr>
</table>

Also included: push notifications and emails in the person's language, a notification inbox, a RevenueCat paywall with weekly / yearly plans and AI credits (one free analysis per account), and in-app account deletion with a full purge.

<br>

## Private by design

<img align="right" src=".github/readme/screens/en/06-privacy.jpg" alt="Privacy screen" width="220">

Evidence of an incident is some of the most sensitive data a person has. Chameleon AI treats it that way.

| | |
| --- | --- |
| 🔐 **Zero-access storage** | Every file is encrypted on the device (AES-256-GCM, one random key per file, authenticated 1 MiB chunks). Uploads are the encrypted file. |
| 🔑 **Keys you hold** | Master keys live in the device keychain. A recovery passphrase (Argon2id) restores them on a new device. |
| 🤖 **AI only when you ask** | For an analysis, the device releases the keys for that run only. Files are decrypted in memory, checked against the capture fingerprint, analyzed, then the copies and keys are deleted. |
| 🔗 **Chain of custody** | A hash chain per incident, on the device and on the server: editing, removing or reordering an entry shows. |
| 👆 **Evidence lock** | Face ID / fingerprint / passcode before evidence opens; it relocks in the background. The app switcher blurs it and Android blocks screenshots on evidence screens. |
| 🔕 **Quiet notifications** | Pushes never carry incident content, only "your report is ready". |

<br clear="right">

<br>

## Architecture

```mermaid
flowchart LR
  subgraph Device["📱 Device (Expo / React Native)"]
    direction TB
    CAP["Capture<br/>video · photo · voice"] --> ENC["Fingerprint + encrypt<br/>SQLite drafts"]
    ENC --> LOCK["Evidence lock<br/>Face ID · passcode"]
  end

  subgraph API["☁️ Expo Router API routes"]
    direction TB
    AUTH["Clerk session check"] --> RL["Rate limits · credits"]
  end

  subgraph Jobs["⚙️ Inngest background jobs"]
    direction TB
    VER["Verify upload<br/>re-hash"] --> AI["Gemini analysis<br/>structured report"]
    AI --> GUIDE["Guidance<br/>official sources"]
  end

  ENC -- "encrypted upload" --> IK[("ImageKit<br/>private files")]
  Device -- "requests" --> API
  API --> DB[("Neon Postgres<br/>Drizzle ORM")]
  API -- "events" --> Jobs
  IK -- "signed 10-min link" --> VER
  Jobs --> DB
  Jobs -- "push · email" --> NOTIFY["Expo push · Resend"]
  NOTIFY --> Device
```

<br>

## Tech stack

<div align="center">

| Layer | Tools |
| --- | --- |
| **App** | Expo SDK 58 · React Native 0.88 · React 19.3 (React Compiler) · Expo Router (typed routes) · TypeScript |
| **UI** | NativeWind v4 · Reanimated 4 · Gesture Handler · `@expo/ui` · expo-image · expo-symbols · expo-glass-effect · Skia |
| **i18n** | i18next · expo-localization · English, French, MSA, Darija with full RTL |
| **Auth** | Clerk: Email OTP, Sign in with Apple, Google |
| **Data** | Neon serverless Postgres · Drizzle ORM · expo-sqlite (on the device) |
| **Backend** | Expo Router API routes · Inngest background jobs |
| **AI** | Google Gemini (analysis, transcription, guidance, Google Search grounding) · OpenAI web search (emergency numbers) |
| **Storage** | ImageKit (private, encrypted evidence and app assets) |
| **Payments** | RevenueCat |
| **Messaging** | expo-notifications (APNs / FCM) · Resend |
| **Monitoring** | Sentry (app, API routes, Inngest) |
| **Delivery** | EAS Build · Submit · Update · CodeRabbit reviews |

</div>

<br>

## Getting started

> [!NOTE]
> The app uses native modules (widgets, camera, encryption, RevenueCat), so it runs in a **development build**, not Expo Go.

**Requirements:** Node.js (current LTS), npm, Xcode (iOS) or Android Studio (Android), and accounts for the services in [`.env.example`](.env.example).

```bash
# 1. Install
npm install

# 2. Configure: copy the variable names and fill in your keys
cp .env.example .env

# 3. Create the database tables on Neon
npm run db:migrate

# 4. Build and run a development build
npm run ios        # or: npm run android

# 5. Next time, just start the dev server
npm start
```

For background jobs, run the Inngest Dev Server next to the app:

```bash
npm run inngest:dev
```

### Scripts

| Command | What it does |
| --- | --- |
| `npm start` | Start the Expo dev server |
| `npm run ios` / `npm run android` | Build and run a development build |
| `npm run lint` | ESLint (`expo lint`) |
| `npm run typecheck` | TypeScript, no emit |
| `npm test` | Unit tests (no paid API calls; PGlite with the real migrations) |
| `npm run db:generate` / `db:migrate` / `db:studio` | Drizzle migrations and studio |
| `npm run inngest:dev` | Local Inngest Dev Server |
| `npm run revenuecat:setup` | Create the RevenueCat entitlement, offerings and products (dry run by default) |

<br>

## Project structure

```text
src/
├── app/            Screens and API routes (Expo Router)
│   ├── (onboarding)/   Language, intro, disclaimer
│   ├── (app)/          Home · Incidents · Settings tabs
│   ├── incident/[id]/  Report, next steps, documents, evidence
│   └── api/            incidents, billing, push, region, vault, webhooks, inngest…
├── components/     UI by feature (record, report, guidance, emergency, ui…)
├── lib/            App code: device database, vault (encryption), custody, toast
├── server/         Server only: Gemini, analysis, guidance, Inngest, Neon schema, email
├── i18n/           EN · FR · MSA · Darija locale files
└── theme/          Brand tokens, typography
modules/            Local Expo modules (fast-access, video-compress)
targets/widgets/    iOS widget extension and controls
drizzle/            SQL migrations
website/            Public website (static, EN / FR / AR)
```

The full spec and the implementation checklist live in [PLAN.md](PLAN.md).

<br>

## Made for Morocco, in four languages

Every screen is translated into **English, French, Modern Standard Arabic and Darija** (Arabic script), with a full right-to-left layout and light, dark and system appearance.

<details>
<summary><b>🇫🇷 Voir en français</b></summary>
<br>
<img src=".github/readme/overview-fr.jpg" alt="Chameleon AI en français" width="100%">
</details>

<details>
<summary><b>🇲🇦 شاهد بالعربية</b></summary>
<br>
<img src=".github/readme/overview-ar.jpg" alt="Chameleon AI بالعربية" width="100%">
</details>

<br>

> [!IMPORTANT]
> Chameleon AI gives guidance, not legal advice. AI observations are not a legal determination, and in an emergency you should always call your local emergency number first.

<br>

<div align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/readme/logo-dark.svg">
    <img src=".github/readme/logo-light.svg" alt="Chameleon AI" width="160">
  </picture>
  <br>
  <sub>Built with Expo in Morocco · <a href="https://chameleonai.pages.dev">chameleonai.pages.dev</a></sub>
</div>
