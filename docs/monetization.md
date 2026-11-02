# Monetization: RevenueCat, free analysis, AI credits

How Chameleon AI charges for AI analysis, and what has to be set up outside the code.
The spec is in [writing-block.md](writing-block.md). The plan checklist is PLAN.md, Phase 11.

## Principles

- RevenueCat handles purchases and paywalls. **Our backend is the only authority** for the free analysis, credit balances, charges and refunds.
- The app never decides access or credits. It shows what `GET /api/billing` returns. After a purchase it calls `POST /api/billing/sync`, and the server re-reads the customer from RevenueCat's REST API with the secret key.
- Recording, saved evidence, existing reports (reading them), checklists, PDF export, places nearby and emergency numbers **never need credits**. Every AI feature does: the report, its updates, Next steps and each written document.
- Prices always come from the store, in the currency of the person's store account. The app never hardcodes a price, and never replaces the store's price with a converted one.
- **Estimate in the local currency:** when the store's currency differs from that of the app's country (the one picked in Settings → Region, else the detected one; `src/lib/billing/country-currency.ts`), the price gets a second, smaller "≈ 20 MAD" next to it (paywall, first-launch paywall, credit packs). It's for reading only: the store's price is what's charged. Rates come through `GET /api/billing/exchange-rate` (`src/server/billing/exchange-rates.ts`, daily rates, cached 6 hours). If the rate is unavailable or over 7 days old, the estimate is simply not shown, and the paywall never waits more than 2.5 s for it.
- **Which currency the store charges:** the Test Store has one fixed USD price per product. Google Play charges in MAD in Morocco, using the prices in Play Console. The App Store lists Morocco under "Rest of World / USD", so people there are billed in USD and see the estimate.

## Products and rules

All rules live in `src/server/billing/config.ts` and change with a deploy, not an app release.

| What | Product id | Store type | Gives |
| --- | --- | --- | --- |
| Weekly plan (target $1.99/week) | `chameleon_weekly` | Auto-renewing subscription, 1 week | 24 credits per weekly billing period |
| Yearly plan (target $29.99/year) | `chameleon_yearly` | Auto-renewing subscription, 1 year | 30 credits per month of the paid year |
| Small pack (target $1.99) | `credits_small` | Consumable | 15 credits |
| Medium pack (target $4.99) | `credits_medium` | Consumable | 45 credits |
| Large pack (target $9.99) | `credits_large` | Consumable | 110 credits |

- Entitlement: `premium`. Both plans unlock it. It means subscription access, not a balance.
- Offerings: `default` (weekly + annual packages, shown by the paywall) and `credits` (the three packs, shown on the credits screen).
- Google Play product ids with a base plan (`chameleon_weekly:weekly`) are matched on the part before `:`.

### What costs credits

Credits are small whole units (a balance never shows a fraction), priced per AI feature from what it really costs to run. Measured on the dev database with `gemini-3.8-flash`: a report with 74 s of video reads ~7.8k tokens and writes ~1.2–2.1k; each photo adds ~1.1k; a Next steps plan with live official research reads ~85–110k and writes ~6–13k, plus its Google Search grounding queries; a written document reads and writes ~1k each. Next steps is by far the most expensive step.

| Feature | Cost | Charge id |
| --- | --- | --- |
| AI report (first analysis of an incident) | 2 + 1 per started 30 s of video (all clips together) + 1 per started 4 photos + 1 for a voice note | `analysis:<incident>:v<n>` |
| "Update report" (the AI reads all the evidence again with the answers or new evidence) | 1 + the same media part | `analysis:<incident>:v<n>` |
| Next steps plan (each plan version: first plan, a refresh after new answers, a new country, an updated report) | 6 with a known country (official sources searched and checked); 2 without (no research) | `guidance:<incident>:g<n>` |
| Written document (statement, timeline, complaint), each time it's written | 1 | `document:<incident>:<kind>:g<n>` |
| Checklists, PDF export, places nearby | free | — |

A typical incident (a minute of video, 3 photos, a voice note, then Next steps) uses 6 + 6 = 12. Sizing rule: AI cost at or under ~40% of a product's revenue after the store's 15% cut, even if every credit is used. With assumed Gemini prices (~$0.50/M input, ~$3/M output, ~$14 per 1,000 search queries) a typical incident costs ~$0.33, so ~$0.028 per credit. Plans give the cheapest credits (~$0.083 each); packs cost $0.13 → $0.09 per credit since they never expire. Check the real cost per credit against the Google Cloud bill and tune `PLANS`, `CREDIT_PACKS` and `PRICING` in `src/server/billing/config.ts` (a deploy, no app release).

The cost is shown before every tap: under "Analyze with AI", in the "Update report" strip, on the Next steps screen ("Prepare my plan", "Update the plan", "Try again"), under "Save and update the plan" for its questions, in the country picker, and on written documents ("Write it", "Update with these details"). Tapping a cost line opens **How credits work** (`/credits-info`), also linked from the paywall ("What does a credit buy?") and the credits screen: every number on it comes from `GET /api/billing`. Because Next steps and documents cost credits, they no longer start by themselves: the person asks, with the cost in front of them (a checklist, and the free plan below, still start by themselves). The app sends the cost as `expectedCost`. If the server's cost is higher, it answers `409 cost_changed` and the app asks the person to confirm. The server never charges more than was shown. `402` opens the paywall or the credits screen; nothing is queued. A run that fails, is superseded or is abandoned gives its credits back (the plan and document Inngest jobs settle their charge; the hourly sweep settles any left open, by charge kind).

### The free analysis

- One per account (the Clerk user id) **and one per email address**, controlled on the server (`billing_accounts.trial_*`, `trial_redemptions`). It is not a store trial and never converts into a subscription. No payment details are needed.
- It covers the first report of one incident, whatever it would cost, **and that incident's first Next steps plan** (free until one plan is ready for it; `freePlanIncidentId` in `GET /api/billing`). A report update, a plan refresh and written documents are never free.
- It is **reserved** when the analysis is queued and **consumed** only when the report is ready. A failed, abandoned or deleted run gives it back. Concurrent requests from several devices can't take it twice (per-account lock in SQL).
- Restoring purchases never recreates it.

#### One per email address

Deleting the account and signing up again, or using a variant of the same address, doesn't bring the free analysis back (`src/server/billing/email-identity.ts`, `drizzle/0014`–`0015`):

- **Every verified address** of the account is read from Clerk (fresh, right before the free analysis is taken). An unverified address never counts.
- Each address is reduced to the mailbox it reaches: lower-cased, Unicode-normalised (NFKC), trailing dot removed, `+tag` dropped, dots ignored for Gmail, and alias domains folded together (`googlemail.com` → `gmail.com`, `me.com`/`mac.com` → `icloud.com`, `protonmail.com`/`pm.me` → `proton.me`, Yandex domains). So `J.Doe+promo@GoogleMail.com` and `jdoe@gmail.com` are the same address.
- Only a **keyed fingerprint** is stored: HMAC-SHA256 with `TRIAL_FINGERPRINT_KEY`, or a key derived from `EVIDENCE_GRANT_KEY`. The address itself is never stored, and without the key nobody can check an address against the table.
- The free analysis is refused if any of the account's fingerprints was used by another account (even a deleted one), or is held right now by another account's run. Each fingerprint is locked in SQL, so two accounts sharing an address can't both take it at the same moment.
- When the run delivers its report, every fingerprint it was taken with is marked `consumed`, for good. If the run fails, the hold is removed, and the address can be used again.
- **Account deletion** removes all billing data except the consumed fingerprints. Those are kept with the account id removed (`user_id = null`). The delete sheet says so in all four languages.
- **Throwaway mailboxes** (a list of common disposable domains, including their subdomains) and accounts with no verified address get no free analysis: Plan & credits shows "Not available for this email", and the paywall opens instead.
- **Limit:** a genuinely different address (a new Gmail account, Apple's "Hide My Email" relay for a different Apple ID) is a different person to us. Device-level limits (App Attest, Play Integrity) would be the next step.
- The paywall appears when the person next asks for paid AI, and once at the end of the first-launch journey (`src/components/onboarding/journey/first-paywall.tsx`), where the free report is the main action, with its own button, and buying is the only thing that asks for an account. It never appears on later launches or while recording. Prices and rules there come from the store and the public `GET /api/billing/catalog`.

### Allowance periods

- **Weekly:** the billing period RevenueCat reports (purchase → expiry). One grant per period, id `allowance:<user>:<period start>`. The credits expire at the end of the period.
- **Yearly:** months counted from the start of the paid year, always from that start, so short months never drift. 31 January is followed by 28 February, then 31 March. The last month is cut at the year's end. Granted lazily: on every balance read or charge, and by the hourly sweep. Never 360 at once. Unused credits don't roll over.
- **Cancelled auto-renewal:** access and the current credits stay until the paid period ends. No allowance comes after it.
- **Billing issue:** access continues during the store's grace period. No new allowance until the renewal succeeds.
- **Refund or early end:** remaining subscription credits are revoked.

### Spending order and packs

- Credits that expire soonest are spent first, so subscription credits go first. Packs come last and never expire while the account exists.
- A pack never activates a subscription. A renewal never touches pack credits.
- Pack credits are granted **only by the server**: from the verified `NON_RENEWING_PURCHASE` webhook, or from RevenueCat's REST record when it includes the store transaction id. Either way the grant id is `topup:<store transaction id>`, so each purchase is granted once.

### Refund policy

- **Pack refunded** (`CANCELLATION` webhook for a pack product): what's left of that pack is removed. Credits already spent from it are **not** clawed back, and the balance never goes negative. The ledger entry records how many were removed and how many were already used (`detail.alreadyUsed`). If the refund arrives before the purchase event, an empty grant takes its place, so the late purchase can't add the credits.
- **Subscription refunded:** access ends, and the remaining subscription credits are revoked. Pack credits are untouched.
- **`REFUND_REVERSED`** for a pack is logged and ignored, for manual review: re-granting a refunded pack automatically isn't worth the risk.
- **Failed AI run:** the reserved credits go back to the grants that paid, or the free analysis becomes available again. Routine technical failures are never charged. A partial report (some evidence couldn't be processed) is a delivered report and is charged.

## Ledger (Neon)

Migrations: `drizzle/0012_billing.sql` (tables), `drizzle/0013_billing_functions.sql` (SQL functions), `drizzle/0014_trial_redemptions.sql` and `drizzle/0015_trial_by_email.sql` (free analysis per email address).

| Table | What |
| --- | --- |
| `billing_accounts` | Per account: free analysis state, and our copy of the subscription (plan, period, expiry, grace, renewal, refund, management URL) |
| `credit_grants` | Credits given: one row per allowance period or pack, with `remaining` and `expires_at` |
| `credit_charges` | One per paid AI run (`analysis:<incident>:v<n>`, `guidance:<incident>:g<n>`, `document:<incident>:<kind>:g<n>`): reserved → captured or released, with the grants that paid |
| `credit_ledger` | Append-only history of every change (grant, reserve, capture, release, expire, revoke, trial_*), with the balance after it |
| `billing_events` | RevenueCat webhook deliveries by event id (dedupe), without prices |
| `trial_redemptions` | One row per keyed email fingerprint that took the free analysis (`reserved` while its run goes, then `consumed`). Kept after account deletion, without the account id |

Every change to a balance goes through a SQL function (`credit_grant`, `billing_authorize`, `credit_capture`, `credit_release`, `credit_revoke`, `credit_expire`). Each runs in one statement, so it is atomic over Neon's HTTP driver, and takes a per-account advisory lock. The invariant `sum(credit_ledger.amount) = sum(credit_grants.remaining)` holds for every account. The tests check it, and `billingStore.reconcile(userId)` returns both totals.

## Flow

1. The app reads `GET /api/billing` and shows the cost.
2. "Analyze with AI" → `POST /api/incidents/:id/analyze` with `expectedCost`. The server calls `billing_authorize`: the free analysis, else credits, else `402 payment_required`. A `402` with `subscription_required` opens the paywall. `insufficient_credits` opens the credits screen, which offers waiting for the next reset (with its date) or buying a pack.
3. The Inngest analysis function settles the charge: captured on "ready", released on failure, supersession or deletion. A run that crashed is released in `onFailure`. Reservations still open after 6 hours are settled by the hourly `billing-sweep`.
4. Purchases: paywall (our own screen `src/app/paywall.tsx`, plans and prices from offering `default`) or a pack (`Purchases.purchasePackage`) → `POST /api/billing/sync` → the server reads RevenueCat → the plan and credits update. Webhooks do the same in the background.
5. Identity: `Purchases.configure` / `logIn` with the Clerk user id, never the email. `logOut` on sign-out. Switching accounts logs in as the new id (`src/components/billing/billing-setup.tsx`).

## Environment variables

| Variable | Where | What |
| --- | --- | --- |
| `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY` | App | Public Apple SDK key (release builds) |
| `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY` | App | Public Google SDK key (release builds) |
| `EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY` | App | Test Store key, used only in development builds |
| `REVENUECAT_SECRET_API_KEY` | Server | Secret key (`sk_…`) for `GET /v1/subscribers/{id}` |
| `REVENUECAT_WEBHOOK_AUTH` | Server | The webhook's Authorization header value (required) |
| `REVENUECAT_WEBHOOK_SIGNING_SECRET` | Server, optional | Turns on HMAC signature checking |
| `TRIAL_FINGERPRINT_KEY` | Server, optional | Key for the email fingerprints (default: derived from `EVIDENCE_GRANT_KEY`). Never change it once in use |

Use separate RevenueCat projects or keys for development, preview and production. Set the `EXPO_PUBLIC_` keys as EAS environment variables per build profile.

## Builds

`react-native-purchases` and `react-native-purchases-ui` contain native code, so **a new development build is needed**: `npx expo run:ios` / `npx expo run:android`, or `npx eas-cli@latest build --profile development`. Expo Go runs RevenueCat in "Preview API mode": mock calls only, never proof that store purchases work. No config plugin is needed.

Android: RevenueCat recommends `launchMode` `standard` or `singleTop` for the purchasing activity. Ours is `singleTask` (Expo's default), which can cancel a purchase if the person leaves to confirm a payment (bank app, 3-D Secure) and comes back through the launcher. It was left unchanged because widgets and deep links rely on it. Decide before release.

## Dashboard and store setup (to do by hand)

None of this has been done from the code. Check each item:

1. Create the RevenueCat project (one for development or sandbox, one for production, or separate keys).
2. Connect the iOS app (App Store Connect API key + In-App Purchase key) and the Android app (Google Play service account).
3. App Store Connect / Play Console: create subscriptions `chameleon_weekly` (1 week) and `chameleon_yearly` (1 year) in one subscription group, with **no free trial or intro offer** (the free analysis is in-app).
4. Create the consumables `credits_small`, `credits_medium`, `credits_large`.
5. RevenueCat → Product catalog: import all five products, and add them to the Test Store for development.
6. Create the entitlement `premium` and attach **only** the two subscriptions (not the packs).
7. Create the offering `default` (set as current) with packages Weekly → `chameleon_weekly` and Annual → `chameleon_yearly`.
8. Create the offering `credits` with three custom packages, one per pack.
9. Paywalls: design the paywall for `default`. Headline "Be ready for whatever happens.", supporting text "Document incidents, understand the evidence, and get clear guidance on what to do next." For each plan, show the localized price, billing period, auto-renewal, credits included (24 per week / 30 per month), that credits reset each period, and that packs exist. Show yearly as the better value only when real prices support it. No fake discounts, no countdowns. Add a close button and Restore. Localize it in English, French and Arabic (Darija screens get Arabic). Configure a dark-mode variant: the RevenueCat paywall follows the **device** appearance, not the app's own Light/Dark setting.
10. Integrations → Webhooks: URL `https://<api host>/api/webhooks/revenuecat`. Development uses the ngrok tunnel. Set the Authorization header value to `REVENUECAT_WEBHOOK_AUTH`, and optionally the signing secret. Send all events, for both sandbox and production.
11. Set up App Store Server Notifications and Google Real-time developer notifications to RevenueCat (faster cancellations and expirations).
12. Set localized prices in both stores (Morocco: MAD where available).
13. Restore behavior (Project settings): the default "Transfer to new App User ID" is supported (the `TRANSFER` event re-syncs both accounts; credits stay with the account that earned them).
14. Customer Center (optional): "Manage subscription" currently opens the store's own subscription page.
15. Test in the sandbox and Test Store: purchase, cancellation inside the purchase sheet, a pending purchase (Ask to Buy), restore, renewal (sandbox renews every few minutes), cancellation, expiration, refund of a pack, and switching accounts on one device.

## Tests

`npm test` runs `src/server/billing/billing.test.ts` against a real Postgres (PGlite, in memory) with every migration applied. No paid purchases are involved. It covers the free analysis (once, concurrency, failure, restore, no conversion), weekly and yearly allowances, cancellation, grace, refund, account isolation, costs, spending order, pack grants and refunds, webhook verification, and the analysis API refusing unpaid work whatever the app sends.
