# Release kit

Everything needed to take a new Expo app from development to the App Store, built from
PETTO's first release.

| File | What it is |
|---|---|
| `MOBILE_APP_RELEASE_PLAYBOOK.md` | The step-by-step guide the agent follows (one-time setup, dev → prod, build, store page, review, after launch, Android placeholder, performance prompt) |
| `.env.template` | Every environment variable of the usual stack, empty and explained. Start of every new project |
| `PAYWALL_SUBSCRIPTIONS_PLAYBOOK.md` | How to build the Free/paid plan with RevenueCat: the screens, every scenario (cancel, re-subscribe, restore, refund…), the server design and the tests |
| `scripts/push-production-env.mjs` | Uploads `.env.production.local` to EAS "production" with the right visibility; skips placeholders, refuses dev-only names |

## At the start of a new app

1. Copy `.env.template` to the new project as `.env`, fill the development values as you
   connect each tool (with the app's own email).
2. Copy `scripts/push-production-env.mjs` into the project's `scripts/`.
3. Make sure `.gitignore` has `.env` and `.env*.local`.

## When the app is finished: the prompt to paste

Copy the kit's three files into the project (e.g. `docs/release-kit/`), then paste this to
the agent:

```
I've finished developing this app and I want to publish it on the App Store.
Read docs/release-kit/MOBILE_APP_RELEASE_PLAYBOOK.md and follow it exactly.

Start with section 3: audit the project and give me the status table before any
instructions. Then guide me one step at a time, in the playbook's order. Wait for me to
confirm, paste output or send a screenshot, and check it before moving on. After each
step, tell me in one sentence what it was for.

Already done on my developer account (skip unless something is missing): <list, e.g.
"Apple Developer Program, bank, tax, DSA", "Expo account", "Sentry org", "RevenueCat">.
This app's email: <app email>. Domain: <domain or "not bought yet">.

Keep explanations simple; English isn't my first language. Never print secrets, never run
the app, and ask me before anything that deploys, builds, submits, uploads secrets or
costs money.
```

## When the app is live and you add features: the prompt to paste

```
This app is live on the App Store. I've added new features/fixes and want to ship them.
Read docs/release-kit/MOBILE_APP_RELEASE_PLAYBOOK.md, section 4.15 ("After launch").
Look at what changed since the last release (git log and the diff), tell me which kind of
change each part is (server only / app JavaScript only / native or big feature), and guide
me through exactly what to run and what to update in App Store Connect, one step at a time.
Ask me before deploying, publishing an update, building or submitting.
```

## When you want to add a paid plan: the prompt to paste

```
I want to add a Free and a paid plan ("Plus") to this app, sold with RevenueCat on the App
Store and Google Play. Read docs/release-kit/PAYWALL_SUBSCRIPTIONS_PLAYBOOK.md and follow it.
Start by proposing the limits table and prices for this app (section 2), and wait for my
approval before writing code. Explain simply; English isn't my first language.
```

## Keep it alive

After each release, update the playbook with what changed or went wrong (a new Apple
screen, a new gotcha, the Android section). It's meant to grow.
