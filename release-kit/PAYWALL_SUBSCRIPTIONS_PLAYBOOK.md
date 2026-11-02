# Paywall & Subscriptions Playbook (RevenueCat)

How to add a **Free / paid plan** to a new Expo app on the usual stack (Expo, Clerk, a
server with API routes, Neon, Inngest, Resend), sold through the **App Store and Google
Play** with **RevenueCat**. Written for the Claude agent working in the app's folder.

Built from PETTO's billing ("Free" and "PETTO Plus"), which shipped and passed real
purchase tests in October 2026. In this file the paid plan is called **Plus**; use the app's
own name for it.

Store setup (App Store Connect products, RevenueCat apps, keys, webhooks) is in
`MOBILE_APP_RELEASE_PLAYBOOK.md`, sections 4.6, 4.7 and 4.14. This file is about **what the
app and the server must do**.

---

## 0. For the agent

1. **Read the app first.** Find what the free plan should limit (the expensive or premium
   features: AI calls, storage, exports, extra items). Propose a **limits table** (section 2)
   and the prices, and get the owner's approval before writing code.
2. **Build in this order:** server plan and limits → event pipeline → mock provider →
   RevenueCat webhook and sync → the app's screens → emails → tests. Each step works and is
   tested before the next.
3. **Follow the rules in section 1.** They prevent the classic subscription bugs (paid
   users stuck on Free, double charges in the database, free users unlocking paid features).
4. **Every screen and string** in all of the app's languages, light and dark mode, right to
   left if the app supports it.
5. **Explain simply** to the owner; show the flows with the screens, not the code.

---

## 1. The rules (non-negotiable)

| # | Rule | Why |
|---|---|---|
| 1 | **The server is the source of truth.** The app's plan is for display only; every limit is checked on the server | A modified app can't unlock anything |
| 2 | **Only one place writes the plan:** a background job applying events. Routes and webhooks only *emit* events | No race conditions, one code path to test |
| 3 | **Every plan change is an event**, applied **once** (unique event id) and **in order** (stale events ignored) | Webhooks are retried and arrive late or twice |
| 4 | **Unknown means Free.** No row, a failed read, an ended period: treat as Free | Never give paid features by accident |
| 5 | **The store, not the app, takes the money and cancels.** The app opens the store's pages | Apple and Google require it |
| 6 | **The core of the app never reads the plan.** Decide which features are always free (e.g. reminders) and keep the plan out of their code | A billing outage must never break the main job |
| 7 | **Ending the plan never deletes data.** Over-limit content stays; only *adding* past the free limit is refused | Users trust you; App Review checks it |
| 8 | **Show the store's own prices** (localized, from the store), with a fallback list | Prices differ by country and currency |
| 9 | **Restore Purchases is always reachable** on the paywall and the account screen | App Store requirement |
| 10 | **Sandbox purchases are refused in production**, except a flag kept on during App Review | Reviewers buy in sandbox |

---

## 2. The plans

One table in the server (e.g. `src/server/plan/limits.ts`), shared with the app through
the entitlement endpoint:

| Limit (example) | Free | Plus |
|---|---|---|
| Main items (pets, projects, …) | 1 | 5 |
| AI messages per local day | 5 | 25 |
| Uploads per item | 3 | 5 |
| Export as PDF | No | Yes |

- **Prices:** monthly and yearly (yearly ~35–40% cheaper per month). A **free trial on the
  yearly plan only** (e.g. 7 days), **once per user**. The store decides who gets it.
- **Always free:** list the core features that never ask for the plan.
- **Daily limits** reset at the user's **local midnight** (store the time zone).

---

## 3. The screens

The paywall is the app's own screens (not RevenueCat's prebuilt paywall), so it matches the
design.

### 3.1 Screen 1: Free vs Plus (the "why")

Opened from: a limit being hit (e.g. adding a 2nd item), the menu ("Plus"), the account
screen, an in-app card.

- **Headline** with the main benefit ("More room for every pet").
- **If opened by a limit:** one line saying which ("The free plan holds 1 pet. With Plus,
  up to 5.").
- **Comparison table:** each limit, Free vs Plus, ✓ / ✗ or numbers; one row "Core features:
  included" on both sides, to show nothing is taken away.
- **Continue** → screen 2. **Close** (×) always visible.

### 3.2 Screen 2: choose the plan (the "how")

- **Two plan cards:** Yearly (selected by default, "Best value", "Save 37%", the per-month
  price, the trial badge) and Monthly.
- **A timeline of what happens** for the selected plan:
  - Trial: "Today: Plus unlocks, nothing to pay" → "Day 7: trial ends, then $29.99/year unless
    you cancel" → "Anytime: cancel in a few taps".
  - No trial: "Today: you pay $X, Plus unlocks" → "Every year/month: renews until you cancel".
- **The button:** "Start free trial" (trial available) or "Subscribe".
- **Under the button** (required by Apple): the price and period in plain words ("7 days
  free, then $29.99/year. Cancel anytime."), and links to **Terms of Use** and **Privacy
  Policy**, and **Restore**.
- Prices come from the store (`priceString`, `pricePerMonthString`, the introductory offer).

### 3.3 After tapping the button

| What happens | The app shows |
|---|---|
| Store sheet closed by the user | Back to screen 2, nothing changed, no message |
| Paid / trial started | "Activating Plus…" while the server confirms, then **"Welcome to Plus"** with the trial end or renewal date → **Continue** |
| Server takes > 30 s to confirm | "Taking longer than usual" + **Check again** (never a raw error) |
| Pending payment / Ask to Buy | "Taking longer than usual" |
| Store error, offline, products not loaded | "Plus isn't active yet. Nothing was charged." + retry |

### 3.4 The account screen: "Your plan"

- **Free:** summary of the limits + "See what Plus adds" + "Restore purchases".
- **Plus:** plan (yearly/monthly), "Free trial until …" / "Renews on …" / "Plus until …
  (canceled)" + **Manage subscription** (opens the store's page) + "Restore purchases".

---

## 4. What each action does (the scenarios)

| Scenario | What the user does | What happens | What they see |
|---|---|---|---|
| **First subscribe** | Taps Subscribe / Start free trial | Store charges (or starts the trial) → RevenueCat → webhook + app sync → plan = Plus | Welcome to Plus; email "Welcome" / "Your free trial has started" with receipt |
| **Trial converts** | Nothing | The store charges at the trial's end → `RENEWAL` | Stays Plus; email "Renewal receipt" |
| **Renewal** | Nothing | Store renews → `RENEWAL` | Stays Plus; renewal receipt email |
| **Cancel** | Manage subscription → store page → Cancel | Store turns renewal off → `CANCELLATION` → status `canceled` | **Keeps Plus until the period (or trial) ends**; "Plus until …"; email "Cancelled: Plus until …". No refund, no charge |
| **Cancel, then re-subscribe before the end** | Turns renewal back on (store page, or Subscribe in the app) | `UNCANCELLATION` → `active` again | Nothing lost; "Renews on …" again; **no extra charge**, the same subscription continues |
| **Cancel, period ends** | Nothing | `EXPIRATION` → Free | Back to Free; **all data kept**; only adding past free limits is refused; email "Plus has ended" |
| **Re-subscribe after it ended** | Subscribes again | A new purchase → `INITIAL_PURCHASE` (or `RENEWAL`) → Plus | Charged now (**no second trial**); email "Welcome back" |
| **Cancel during the trial** | Cancels before day 7 | `canceled` (trialing) | Keeps Plus **until the trial's end**, then Free, **never charged** |
| **Switch monthly ↔ yearly** | In the store's page | `PRODUCT_CHANGE` → the server re-reads the subscription | Upgrade applies at once; downgrade at the next renewal (Apple) |
| **Billing problem** (card expired) | Nothing | `BILLING_ISSUE`; with a grace period → Plus extended through it | Stays Plus during grace; ends if never fixed |
| **Refund** (Apple/Google refunds) | Asks the store | `CANCELLATION` with reason refund → Free **now** | Free; data kept |
| **Restore** (new phone, reinstall) | Taps Restore | SDK `restorePurchases` → server re-reads RevenueCat | "Your Plus is active until …" or "No subscription on this account; if you bought it with another account, sign in with it" |
| **Restore on another app account** | Restores on account B what was bought on account A | RevenueCat `TRANSFER`: Plus moves A → B | A becomes Free, B becomes Plus (one subscription = one account) |
| **Sign out / switch account** | Signs out | SDK `logOut` / `logIn(newUserId)` | The next account sees its own plan, never the previous one's |
| **Delete account** | Deletes the account | Data and billing rows deleted | Tell them to cancel in the store too (the app can't cancel); App Review checks this |

**Restore, in one sentence:** it doesn't buy anything; it asks the store "what has this Apple
ID / Google account already paid for?" and gives that plan to the signed-in account.

---

## 5. Architecture

```
App: Subscribe / Restore → RevenueCat SDK (store sheet)
  │                         then POST /api/billing/sync ─▶ background job reads RevenueCat's REST API
  ▼                                                          → one `synced` event
Store → RevenueCat ──webhook──▶ /api/webhooks/revenuecat (Authorization checked)
                                  → normalized events
  │  emitBillingEvent(): store the event (unapplied) + queue "billing/event.received"
  ▼
apply-billing-event (background job, one user at a time)
  │  one transaction: lock the user's entitlement row → reduce(event) → mark the event applied
  │  → then "billing/entitlement.changed" (emails)
  ▼
GET /api/billing/entitlement → { plan, status, periodEnd, trialUsed, limits, usage, pending }
  ▲
App polls it ("Activating…") until pending is false
```

### 5.1 Identity

Configure the RevenueCat SDK with the **auth provider's user id** (Clerk id) as RevenueCat's
app user id, **before** any purchase. Never purchase anonymously. `logIn(id)` on sign-in /
account switch, `logOut()` on sign-out. The webhook then names your user directly.

### 5.2 The event model

| Event | Effect |
|---|---|
| `subscription.started` | Plus `active` until `periodEnd` |
| `trial.started` | Plus `trialing` until `trialEnd`; trial marked used |
| `renewed` | Plus `active`, new `periodEnd` |
| `canceled` | `canceled`: Plus stays until the end |
| `uncanceled` | `active` again (or `trialing`) |
| `extended` | `periodEnd` later, nothing paid (grace period, extension) |
| `synced` | The state RevenueCat reports (after purchase / restore) |
| `expired` | Free (ignored if a renewal came after it, unless authoritative: expiry, refund, transfer) |

The reducer `reduce(current, event)` is a **pure function** with unit tests for every row.
Each event id applies once (unique column, claimed in the same transaction); an event older
than the user's last applied event is ignored ("stale").

### 5.3 RevenueCat webhook → events

| RevenueCat | Event |
|---|---|
| `INITIAL_PURCHASE` with `period_type` `TRIAL` | `trial.started` |
| `INITIAL_PURCHASE` otherwise | `subscription.started` (with the price paid) |
| `RENEWAL` | `renewed` |
| `CANCELLATION` | `canceled` |
| `CANCELLATION` with `cancel_reason` `CUSTOMER_SUPPORT` (refund), or already ended | `expired` (authoritative) |
| `UNCANCELLATION` | `uncanceled` |
| `EXPIRATION` | `expired` (authoritative) |
| `BILLING_ISSUE` with grace period | `extended` to the grace end |
| `SUBSCRIPTION_EXTENDED` | `extended` |
| `PRODUCT_CHANGE`, `REFUND_REVERSED` | re-read the subscription (`synced`) |
| `TRANSFER` | `expired` on the old user, `synced` on the new |
| `TEST`, anything else | ignored, answer 200 |

Event id = `rc_<RevenueCat id>`; `occurredAt` = `event_timestamp_ms`. Ignore anonymous users,
other products, unknown users, and **sandbox events in production** unless the sandbox flag is
on. Answer 401 to a wrong Authorization, 500 if queuing failed (RevenueCat retries).

### 5.4 Safety net

A cron job (e.g. every 30 min) emits `expired` for periods that ended more than **1 hour**
ago without renewal (a late renewal must not drop the user to Free in between). Its event
id is fixed per user and end date, so reruns do nothing.

---

## 6. Server enforcement

- **Refuse at the start**, before any expensive work (AI call, upload): a Free user at the
  limit gets `403 { code: "plan_limit", limit: "<which>", plan: "free" }`. The app opens the
  paywall on that code, with the right reason line.
- A **Plus** user at Plus's limit gets a calm refusal ("daily limit reached"), no paywall.
- **Atomic counters** for daily limits (take one, then work), so two requests can't both pass.
- Deleting is always allowed, even over the limit.

---

## 7. Emails (Resend)

On every applied change, in the user's language: Welcome / Welcome back, Trial started (end
date and price), Renewal receipt, Cancelled (Plus until …, data kept), Ended (back on Free,
data kept). Receipts show the amount the store charged (from the webhook) or the list price.
Idempotency key per event, so a retried job never emails twice. From `hello@<domain>`,
reply-to the app's support email.

---

## 8. Development and testing

- **Mock provider** (development only, refused in production): routes that emit the same
  events (subscribe, cancel, reset), so the whole flow works before any store account exists.
- **RevenueCat Test Store** in development builds; **Apple sandbox** in TestFlight.
- **Unit tests:** the reducer (every event × every state), the webhook mapping, stale and
  duplicate events, the limits, "the core never imports billing".

**Before release, test on a real device (TestFlight):**

| Test | Expect |
|---|---|
| Buy yearly (trial) | Welcome screen, Plus features unlock, trial email |
| Buy monthly (another tester) | Charged email/receipt |
| Close the store sheet | Nothing changes |
| Cancel in the store | "Plus until …", still Plus |
| Turn renewal back on | "Renews on …" |
| Let it expire (sandbox periods are minutes) | Free, all data kept, ended email |
| Restore after reinstall | Plus back |
| Restore on another account | Moves to it |
| Sign out / in as someone else | Each sees their own plan |
| Airplane mode during purchase | Calm message, nothing charged twice |

Before this works at all, the store side must be complete; see the release playbook 4.14
(Paid Apps agreement Active, products ready, **app pricing and availability set**).

---

## 9. App Store review checklist for subscriptions

- Price, period and auto-renewal stated near the buy button.
- Links to Terms of Use (EULA) and Privacy Policy on the paywall **and** in the store
  description.
- Restore Purchases on the paywall.
- No dark patterns: Close visible, no fake countdown, the trial's price after the trial stated.
- The free plan stays useful; ending Plus doesn't delete data.
- Review notes: where the paywall is, that purchases work in sandbox, where account deletion is.
- Subscription review screenshot of the real paywall in App Store Connect.

---

## 10. Files to create (typical layout)

| Server | App |
|---|---|
| `server/plan/limits.ts` (the table) | `billing/purchases.ts` (SDK: configure, logIn/Out, offerings, purchase, restore, managementURL) |
| `server/plan/entitlement.ts` (read the plan, `effectivePlan`, `planLimitError`) | `hooks/use-entitlement.ts` (GET entitlement, cached per user) |
| `server/billing/events.ts` (types + pure reducer) | `hooks/use-plus-offer.ts` (store prices, trial, fallback) |
| `server/billing/apply.ts` + `neon-store.ts` (the transaction) | `hooks/use-plus-purchase.ts` (purchase/restore → sync → poll) |
| `server/billing/revenuecat-provider.ts` (webhook → events) | `app/plus.tsx` (screens 1 and 2 and the result states) |
| `server/billing/revenuecat-sync.ts` (REST read → `synced`) | `utils/paywall.ts` (open the paywall on `plan_limit`) |
| `routes/api/webhooks/revenuecat`, `billing/sync`, `billing/entitlement` | Account "Your plan" card |
| Inngest: apply-billing-event, sync-billing-customer, expire-entitlements, send-billing-email | i18n strings for every screen and email |
| DB: `entitlements` (one row per user), `billing_events` (audit, unique id) | |

Env: see `.env.template` (RevenueCat section).
