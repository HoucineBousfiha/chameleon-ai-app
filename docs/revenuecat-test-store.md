# RevenueCat Test Store: setup and test guide

The Test Store lets you test every purchase in a development build without App Store or Google Play accounts. Instead of the store's sheet, RevenueCat shows its own sheet with **Successful purchase / Failed purchase / Cancel**. How billing works is described in [monetization.md](monetization.md).

The app already uses `EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY` in development builds (`__DEV__`), and only there. A release build (TestFlight, Play internal track) with a Test Store key crashes on purpose.

## 1. In the RevenueCat dashboard (you)

1. **Create the project:** https://app.revenuecat.com → New project → "Chameleon AI (dev)".
2. **Turn on the Test Store:** Project → **Apps & providers** → section **Test configuration** → create the **Test Store**. Copy its **public API key**.
3. **Project ID:** Project settings → **General** → copy the project ID.
4. **Secret key for the server (v1):** Project settings → **API keys** → **+ New** → version **V1**, secret. The server uses it to read a customer's purchases.
5. **Secret key for the setup script (v2):** same page → **+ New** → version **V2**, permissions **Project configuration: read & write** (apps, products, entitlements, offerings, packages, integrations) → Generate. Only the setup script uses it.

## 2. In `.env` (you)

`REVENUECAT_WEBHOOK_AUTH` is already filled with a random secret. Keep it as is. Fill in:

```bash
EXPO_PUBLIC_REVENUECAT_TEST_STORE_API_KEY=   # step 1.2 (public Test Store key)
REVENUECAT_PROJECT_ID=                       # step 1.3
REVENUECAT_SECRET_API_KEY=                   # step 1.4 (v1 secret)
REVENUECAT_V2_API_KEY=                       # step 1.5 (v2 secret, script only)
```

`API_ORIGIN` must be your ngrok tunnel to the dev server; it's already set. The webhook goes to `<API_ORIGIN>/api/webhooks/revenuecat`.

## 3. Create products, entitlement, offerings and webhook (script)

```bash
npm run revenuecat:setup             # shows what it would create
npm run revenuecat:setup -- --apply  # creates it (safe to run again)
```

This creates:

| What | Details |
| --- | --- |
| Products | `chameleon_weekly` (subscription, 1 week), `chameleon_yearly` (subscription, 1 year), `credits_small`, `credits_medium`, `credits_large` (consumables) |
| Entitlement | `premium` ← weekly + yearly (not the packs) |
| Offering `default` (current) | packages `$rc_weekly` → weekly, `$rc_annual` → yearly |
| Offering `credits` | packages `credits_small`, `credits_medium`, `credits_large` |
| Webhook | `<API_ORIGIN>/api/webhooks/revenuecat`, Authorization = `REVENUECAT_WEBHOOK_AUTH` |

If the script reports an error, send me its output.

## 4. Finish in the dashboard (you)

1. **Prices:** Product catalog → each Test Store product → set the price: weekly $1.99, yearly $29.99, packs $1.99 / $4.99 / $9.99. The API can't set prices. If a product can't be edited, delete it and re-run the script, then set the price when you create it.
2. **Paywall:** Offerings → `default` → **Paywall** → create one from a template. Use the headline "Be ready for whatever happens." and the text "Document incidents, understand the evidence, and get clear guidance on what to do next." For both plans, show the price, the billing period, the credits ("10 AI credits every week" / "30 AI credits every month") and that the plan renews automatically. Add a close button and a Restore button, and turn on dark mode. Publish it.
3. **Webhook check (optional):** Integrations → Webhooks → your webhook → **Send test event**. Expected: "200". The server records it and ignores `TEST`.
4. **Signing secret (optional):** copy it from the webhook page into `REVENUECAT_WEBHOOK_SIGNING_SECRET` to check signatures too.

## 5. Database, build, start (you)

```bash
npm run db:migrate          # billing tables (0012–0015) on the dev database
npx expo run:ios            # or: npx expo run:android  (new native build: RevenueCat SDK)
```

Then start as usual: `npm start` (restart it after changing `.env`; `EXPO_PUBLIC_` values are read at start), `npm run inngest:dev`, and the ngrok tunnel. Webhooks are processed by Inngest, so the Inngest Dev Server must run.

## 6. What to test

Sign in first: purchases belong to an account.

| # | Test | Expected |
| --- | --- | --- |
| 1 | New account → record → **Analyze with AI** | Under the button: "Your first analysis is free". Report ready. Settings → Plan & credits → Free analysis: **Used** |
| 2 | Second incident → Analyze | Paywall opens (nothing uploaded) |
| 3 | Paywall → Weekly → **Cancel** in the Test Store sheet | Back on the paywall, no message |
| 4 | Weekly → **Failed purchase** | Toast "The purchase didn't go through" |
| 5 | Weekly → **Successful purchase** | Toast "You're subscribed…", paywall closes. Plan & credits: Weekly, renews on…, **10** credits |
| 6 | Run `npm run revenuecat:check -- <your Clerk user id>` | Shows the `premium` entitlement and `chameleon_weekly`. **Send me the output if it's empty**: the server reads this record |
| 7 | Analyze (≤ 2 min of video) | "Uses AI credits: 1 · Available: 10" → 9 left |
| 8 | Answer a report question → **Update report** | Strip says "Uses AI credits: 1" → 8 left |
| 9 | Plan & credits → **Buy credits** → 5 credits → Successful | Toast "Credits added"; Bought: 5 |
| 10 | Spend all credits, then Analyze | Credits screen: "You've used your AI credits", next credits date, packs |
| 11 | Wait ~5 min (Test Store renews weekly plans every 5 min, 5 times) | Plan & credits: plan credits back to 10, bought credits unchanged |
| 12 | Yearly plan instead (renews every hour) | 30 credits, next credits in a month |
| 13 | Sign out → sign in with another account | No plan, no credits of the first account |
| 14 | Delete that second account, sign up again **with the same email** (or `you+test@gmail.com` for Gmail) | Free analysis: **Used** |
| 15 | **Restore purchases** (first account) | Toast "Purchases restored", same plan |
| 16 | After 5 renewals (~25 min weekly) | Plan ends: "Ended", Analyze opens the paywall; reports and evidence still open |

The Inngest Dev Server (http://localhost:8288) shows each RevenueCat event (`billing/revenuecat.received`) and its outcome.

## What the Test Store can't test

Real store prices and currencies, Ask to Buy / pending payments, billing-issue grace periods, store refunds, and the store's own subscription page ("Manage subscription"). These need App Store sandbox or Google Play test tracks later.
