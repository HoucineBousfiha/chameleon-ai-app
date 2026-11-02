# App Store release: Chameleon AI

Guide: [release-kit/MOBILE_APP_RELEASE_PLAYBOOK.md](../release-kit/MOBILE_APP_RELEASE_PLAYBOOK.md). Every step is confirmed with a screenshot or command output.

| Item | Value |
|---|---|
| App name (store) | Chameleon AI: Incident Guide |
| Name under the icon | Chameleon AI |
| Bundle ID | `com.houcine-expo.chameleon-ai-app` (widgets: `.widgets`) |
| App group | `group.com.houcine-expo.chameleon-ai-app` |
| Team ID | `PTSLRDC539` |
| App email | `chameleonai.contact@gmail.com` |
| Domain | `chameleonai.app` (free on 2026-11-02, not bought yet) |
| Website | `https://chameleonai.pages.dev` |
| Server URL | Not deployed |
| Languages | English, French, Arabic (Darija in the app reads the Arabic store page) |
| Runs on iPad? | No (`supportsTablet` not set), so no iPad screenshots |
| Subscriptions | `chameleon_weekly` ($1.99/week), `chameleon_yearly` ($29.99/year), no trial or intro offer |
| Consumables | `credits_small` ($1.99, 15), `credits_medium` ($4.99, 45), `credits_large` ($9.99, 110) |
| RevenueCat | Entitlement `premium` (subscriptions only). Offerings `default`, `credits` |

## Code to change before the first store build

- [x] One API bundle: `src/app/api/[...path]+api.ts` and `src/server/router.ts`. Server code went from 231 MB to 23 MB. Confirm on the first real deploy
- [ ] Native Sign in with Apple (`useSignInWithApple`, `expo-apple-authentication`) (code reviewed, not yet tested on a device)
- [ ] Sign in with Apple token revocation on account deletion: not handled in our code, confirm with Clerk (Apple TN3194) (code done, not yet tested on a device)
- [x] `expo-updates`: `runtimeVersion` (appVersion), `updates.url`, channels (needs a new native build)
- [x] `eas.json`: `environment`, `node`, `channel`; `deploy:server` script
- [x] `eas.json`: `submit.production.ios.ascAppId` = `6829635596`
- [ ] Export compliance: owner's declaration, see Decisions. `usesNonExemptEncryption` stays unset until it is answered
- [ ] Third-party AI (guideline 5.1.2(i)): the disclaimer and privacy policy name Google; check OpenAI
- [ ] Decide whether sandbox purchases stay allowed in production (no check in the server today)

## Steps

### App Store Connect
- [x] 1. Business: agreements, bank, tax, DSA all Active (2026-11-02)
- [x] 2. New App created: Apple ID `6829635596`, SKU `chameleon-ai-ios`
- [x] 3. Pricing and Availability: $0.00, 175 countries, Mac and Vision Pro unticked (confirm Save at the purchase test)
- [x] 4. App ID number in `eas.json`, `APP_STORE_ID`
- [x] 5. Subscription group `22536452`: yearly level 1 ($29.99), weekly level 2 ($1.99). App Store only, multiseat not allowed. Review screenshots still to add
- [ ] 6. Three consumables
- [ ] 7. Small Business Program (DSA trader status already set on the app)

### Production services
- [ ] 8. Domain and website
- [ ] 9. Neon production database, migrations verified
- [ ] 10. Inngest production keys
- [ ] 11. Clerk production instance (Apple, Google, native app)
- [ ] 12. Gemini and OpenAI production keys with spending limits
- [ ] 13. ImageKit production decision
- [ ] 14. RevenueCat App Store app, keys, notifications, products
- [ ] 15. Resend domain, SPF, DMARC

### Deploy
- [ ] 16. Upload env, deploy server, set the server URL
- [ ] 17. Inngest sync, Clerk webhook, RevenueCat webhook, redeploy
- [ ] 18. Sentry production alerts

### Build and test
- [ ] 19. Production build, submit to TestFlight
- [ ] 20. Test sign-in, main flows, languages, dark mode
- [ ] 21. Purchase tests: subscriptions, packs, restore, cancel

### Store page and review
- [ ] 22. Texts, URLs, category, age rating, App Privacy
- [ ] 23. Screenshots (`marketing/app-store`), purchase review screenshots
- [ ] 24. Demo account (email + password) with credits, review notes
- [ ] 25. Device Trust off, submit with the purchases, manual release

## Decisions

- 2026-11-02: production env lives in `.env.prod.local`, not the playbook's `.env.production.local`: Expo auto-loads that name in production-mode exports. `EVIDENCE_GRANT_KEY`, `TRIAL_FINGERPRINT_KEY` and `REVENUECAT_WEBHOOK_AUTH` were generated new for production. Sentry uses the same project as development, separated by `SENTRY_ENVIRONMENT`.
- 2026-11-02, encryption facts: evidence is encrypted with AES-256-GCM through `expo-crypto`, which uses Apple's CryptoKit and CommonCrypto on iOS. Argon2id from `@noble/hashes` (JavaScript) derives the backup key from a passphrase. No own or non-standard algorithm. Plus normal TLS. The app is secure storage of personal content, and Apple lists Secure Storage as a French control item, so the France answer needs checking with ANSSI.
