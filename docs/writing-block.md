#  CHAMELEON AI MONETIZATION
## RevenueCat Subscriptions, Paywall, Free Trial, AI Credits & Credit Top-Ups

## 1. Mission

Implement the complete monetization system for the existing Chameleon AI mobile application.

**RevenueCat will be our subscription and paywall provider.**

The application already has its core incident-recording, AI-analysis, incident-reporting, and guidance workflows.

Your responsibility is to implement a complete, reliable monetization system that integrates with the existing application.

This includes:

1. RevenueCat SDK integration.
2. RevenueCat Paywalls.
3. Weekly and yearly subscriptions.
4. One complete free incident-analysis trial.
5. Subscription entitlement management.
6. Server-managed AI-credit ledger.
7. AI-credit consumption and refunds.
8. Additional one-time credit purchases.
9. Subscription renewal and credit-reset handling.
10. Purchase restoration.
11. Subscription management.
12. Monetization-related UI and user experience.
13. Backend security and purchase verification.
14. Testing and production configuration.

**Do not simply create a paywall UI. Implement the complete purchase, subscription, and credit-management workflow.**

You already know the existing codebase. Inspect it first, reuse existing implementations, and integrate everything into the current architecture.

Do not unnecessarily modify unrelated features.

---

# 2. Phase One: Inspect the Existing Codebase

Before coding, inspect the actual project.

Understand:

- The existing Expo and React Native configuration.
- The current Expo SDK and native build configuration.
- Existing Clerk authentication and user identification.
- Backend architecture and API endpoints.
- Neon PostgreSQL schema and migration conventions.
- Existing Inngest background jobs.
- Existing AI-analysis workflows.
- Existing subscription or payment integrations, if any.
- Existing AI-credit implementation, if any.
- Existing incident-recording and evidence-storage logic.
- Existing user profile and settings screens.
- Existing paywall designs or monetization screens.
- Current environment-variable configuration.
- Existing tests and project conventions.

Determine which components can be reused and which need to be implemented.

Do not introduce a second authentication system, billing system, database, or job-processing architecture.

Do not assume that monetization is entirely new if some parts already exist.

After completing the inspection, proceed with implementation.

# 3. RevenueCat Integration

RevenueCat is the central provider for subscription and in-app purchase management.

Use the official RevenueCat React Native SDK compatible with the project's actual Expo SDK and React Native versions.

Inspect current official installation documentation before choosing package versions or implementation methods.

For Expo, use the appropriate packages:

- `react-native-purchases`
- `react-native-purchases-ui`

Use RevenueCat's native Paywall functionality as the primary paywall provider.

Do not build a separate payment-processing system or attempt to implement Apple StoreKit and Google Play Billing independently.

## 3.1 SDK initialization

Initialize RevenueCat correctly for both iOS and Android.

Configure platform-specific public SDK keys using environment variables.

Example configuration:

- `EXPO_PUBLIC_REVENUECAT_IOS_API_KEY`
- `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY`

These are public mobile SDK keys, not secret API keys.

Never expose the RevenueCat secret API key or webhook authorization secret in the mobile application.

Initialize RevenueCat using the existing authentication lifecycle.

## 3.2 Connect RevenueCat with Clerk

The existing application uses Clerk for authentication.

Use the stable, unique internal authenticated user ID as the RevenueCat App User ID.

Requirements:

- Never use the user's email address as their RevenueCat App User ID.
- Use a stable account identifier.
- Call the appropriate RevenueCat login operation when the authenticated user becomes available.
- Handle account switching correctly.
- Handle logout and authentication changes.
- Associate purchases with the correct account.
- Ensure subscriptions and purchases remain accessible across supported devices.
- Avoid accidentally creating separate RevenueCat customers for the same authenticated user.

The RevenueCat identity must remain synchronized with Clerk.

Anonymous recording may continue according to the existing application design. However, trial eligibility and purchase ownership must be safely associated with an authenticated account.

## 3.3 Expo development-build requirement

Inspect the existing development environment.

RevenueCat's native purchase functionality must be tested in an appropriate Expo development build.

Expo Go may support preview behavior, but must not be considered proof that real store purchases work.

Configure the required native dependencies and EAS build settings.

Document the necessary build commands and platform-specific configuration.

---

# 4. RevenueCat Product and Offering Configuration

Use RevenueCat's Product Catalog, Entitlements, Offerings, and Paywalls.

Create an implementation that reads available products and prices dynamically from RevenueCat.

Do not hardcode product prices in the frontend.

The following product identifiers are suggested naming conventions, not assumptions about existing dashboard configuration.

They should be configurable and documented.

## 4.1 Subscription products

Weekly subscription:

- Suggested product ID: `chameleon_weekly`
- Price target: $1.99 per week.
- Allowance: 10 AI credits per weekly billing period.

Yearly subscription:

- Suggested product ID: `chameleon_yearly`
- Price target: $29.99 per year.
- Allowance: 30 AI credits per monthly period.

Both products should unlock the same main subscription entitlement, unless the existing architecture demonstrates a genuine need for different entitlement levels.

Suggested entitlement identifier:

`premium`

The entitlement represents subscription access. It does not represent the user's AI-credit balance.

## 4.2 RevenueCat Offering

Create or use a default offering with:

- Weekly package.
- Annual package.

Suggested offering identifier:

`default`

The paywall must retrieve the current offering and its available packages dynamically.

The UI must support situations where an offering or product is temporarily unavailable.

Do not silently substitute another product.

Document the exact dashboard configuration required for these identifiers.

## 4.3 Localized store prices

The requested prices are initial USD price targets.

Use the actual localized product price returned by the store/RevenueCat.

For example, a user in Morocco may see a localized currency depending on the App Store or Google Play storefront.

Do not display a hardcoded `$1.99` when the actual localized store price is different.

Make the billing frequency explicit in all cases.

---

# 5. Free Trial: One Complete Incident-Analysis Experience

The free trial is an important part of the product.

Every eligible new user must be able to experience the application's main value before being asked to subscribe.

The initial trial should grant **one complete incident-analysis experience**.

It should include:

1. Creating or selecting an incident.
2. Recording or uploading supported media.
3. Submitting the incident for AI analysis.
4. Completing Step 4: AI analysis.
5. Generating Step 5: the structured incident report.
6. Accessing the evidence timeline.
7. Receiving the initial Step 6 personalized guidance experience.
8. Reviewing the result before being asked to purchase further paid AI functionality.

The trial is an application-level free benefit.

**Do not implement it as an automatically converting App Store or Google Play subscription trial unless explicitly configured as a separate business decision.**

The intended initial experience is:

- One complete analysis for eligible users.
- No payment details required to consume that free analysis.
- No automatic subscription conversion.
- The user must explicitly choose a subscription and complete a store purchase to become a paying subscriber.

Do not charge the user automatically after the free analysis.

## 5.1 Trial eligibility

Trial eligibility must be controlled by the backend.

Do not rely on:

- Local storage.
- AsyncStorage.
- A frontend boolean.
- A client-generated user identifier.
- A local counter.

Store trial eligibility and consumption in the existing database architecture.

Requirements:

- One free complete analysis per eligible authenticated account.
- Trial must be granted only once.
- Multiple devices must not grant multiple free trials.
- Concurrent requests must not consume multiple trial allowances.
- Failed processing must not permanently consume the free trial.
- Repeated retries must not consume additional trial allowances.
- Restoring a purchase must not recreate a consumed free trial.

Define an atomic trial-claiming process.

The trial becomes consumed only when the complete defined experience successfully finishes according to the backend workflow.

If the processing job fails or cannot produce the promised result, use the existing failure and retry logic to preserve trial eligibility where appropriate.

Persist:

- Whether the user is eligible.
- Whether the trial has been claimed.
- The related incident.
- Processing status.
- Completion timestamp.
- Any applicable failure or release information.

## 5.2 When to display the paywall

Do not interrupt incident recording with a paywall.

Allow the user to record, upload, and securely preserve incidents.

After the first free experience has been successfully completed, display the RevenueCat paywall when the user next attempts to access paid AI functionality.

The user must be able to access their completed report and existing evidence even without an active subscription.

Do not show the paywall merely because the user opens the app or creates a new incident.

---

# 6. Subscription Paywall

Use RevenueCat Paywalls as the primary paywall provider.

Configure the paywall through the RevenueCat dashboard when supported, allowing copy, layouts, and product presentation to be updated without requiring a mobile-app release.

The paywall should follow the existing Chameleon AI visual identity and product positioning.

Suggested headline:

**Be ready for whatever happens.**

Supporting text:

**Document incidents, understand the evidence, and get clear guidance on what to do next.**

## 6.1 Weekly plan

Display:

- $1.99 per week as the initial USD price target.
- Explicit weekly billing.
- 10 AI credits per weekly billing period.
- Access to the included subscription features.
- Option to purchase additional credits.

## 6.2 Yearly plan

Display:

- $29.99 per year as the initial USD price target.
- Explicit yearly billing.
- 30 AI credits per monthly period.
- Access to the included subscription features.
- Option to purchase additional credits.

The yearly plan should be presented as the better-value option when supported by the actual product pricing.

Do not hide the weekly alternative.

Do not create misleading discounts or inflated crossed-out prices.

## 6.3 Paywall disclosures

Clearly communicate:

- Actual localized price.
- Billing period.
- Automatic renewal behavior.
- Cancellation information.
- Included AI-credit allowance.
- Credit reset policy.
- One-time credit top-up availability.
- Terms of Service.
- Privacy Policy.
- Applicable trial information.

A subscription must only be started through the appropriate user-initiated store purchase.

Do not use misleading countdowns, fake scarcity, or deceptive purchase buttons.

## 6.4 Purchase lifecycle

Handle:

- Purchase initiated.
- Purchase completed.
- Purchase cancelled by the user.
- Purchase failed.
- Pending or deferred transactions, when supported.
- Entitlement activation.
- Subscription restoration.
- Paywall dismissal.

After successful purchase, refresh RevenueCat CustomerInfo and synchronize the subscription state with the backend.

Do not unlock protected backend functionality solely because the frontend received a successful-looking purchase callback.

---

# 7. Subscription Entitlements and Access Control

Use RevenueCat Entitlements to represent paid subscription access.

Suggested entitlement:

`premium`

The backend must maintain a reliable subscription-status representation based on RevenueCat events and/or server-side verification.

Do not trust a client-provided `isPremium: true` value.

The backend must validate subscription access before processing protected AI operations.

Handle these situations correctly:

- New subscription.
- Active subscription.
- Subscription renewal.
- User cancels automatic renewal.
- Subscription remains active until its expiration.
- Subscription expiration.
- Billing issue.
- Grace period, if configured.
- Subscription restoration.
- Plan change.
- Refund.
- Account switching.

**Important:** A cancellation event does not necessarily mean access should be removed immediately.

The user may have already paid for the current billing period and should retain access until the actual entitlement expiration.

Similarly, a temporary billing issue should not automatically revoke access if RevenueCat or the store still reports an applicable active or grace-period entitlement.

Use the actual subscription state and relevant event semantics.

---

# 8. AI Credit System

RevenueCat manages purchases and subscription information.

**The Chameleon AI backend owns the AI-credit ledger.**

Do not use RevenueCat as the database for credit balances or credit consumption.

The system must be server-controlled and consistent across all the user's devices.

Credits represent an AI-processing allowance, not an incident-recording allowance.

Users must always be able to create incidents and preserve evidence, subject to the existing app capabilities and storage rules.

## 8.1 Subscription allowances

Use the following initial business rules.

| Plan | Price target | Included allowance |
|---|---:|---:|
| Weekly | $1.99/week | 10 credits per weekly period |
| Yearly | $29.99/year | 30 credits per monthly period |

These allowances must be configurable on the backend.

Do not hardcode allowance calculations independently across multiple frontend screens.

## 8.2 Weekly subscription credits

For an active weekly subscriber:

- Grant 10 credits for the applicable weekly billing period.
- Grant the next allowance when the next weekly period begins.
- Do not grant multiple allowances for the same billing period.
- Expire unused subscription credits when their applicable period ends.
- Handle cancellation and expiration correctly.

Use RevenueCat's authoritative subscription and billing events to establish the applicable period.

## 8.3 Yearly subscription credits

For an active yearly subscriber:

- Grant 30 credits per monthly allowance period.
- Do not grant 360 credits immediately at the beginning of the year.
- Refresh the monthly allowance while the annual entitlement remains active.
- Unused monthly subscription credits do not roll over.
- Prevent duplicate monthly grants.

RevenueCat's annual subscription renews annually, not monthly.

Therefore, implement a separate server-side monthly allowance mechanism for yearly subscribers.

Use a reliable period calculation anchored to the subscription start date and a well-defined monthly renewal rule.

Use the existing background scheduler or a safe, idempotent lazy-grant mechanism when retrieving the balance or starting an AI operation.

Do not rely on the mobile device's clock to grant credits.

If a subscriber cancels but retains active entitlement until the paid expiration date, apply the allowance policy according to the remaining active subscription period.

Do not grant credits beyond the active paid period.

## 8.4 Credit consumption

Use these initial operation costs:

| AI operation | Initial cost |
|---|---:|
| Standard incident analysis | 1 credit |
| Longer or more detailed video analysis | 2–3 credits |
| Optional enhanced report generation | 1 additional credit |

These are configurable product rules.

Inspect the actual AI workflow and its processing requirements before assigning operation tiers.

The normal Step 4, Step 5, and initial Step 6 output should be treated as one clearly defined standard incident-analysis experience unless the existing product design requires an explicitly disclosed additional operation.

Do not accidentally charge one credit independently for every internal AI stage.

Calculate and communicate the expected cost before starting expensive processing whenever practical.

If processing requirements are estimated dynamically, communicate the applicable credit cost before the user commits.

Never unexpectedly deduct extra credits after processing begins.

## 8.5 Deduction rules

All credit deductions must happen on the backend.

Requirements:

- Atomic deductions.
- Sufficient-balance validation.
- Idempotent processing.
- Transaction-safe accounting.
- No duplicate charges from retries.
- No charges for routine technical failures.
- No duplicate deductions for completed work.
- Accurate tracking of refunded or reversed transactions.

When a job starts, reserve the applicable credits using an appropriate transactional mechanism.

After a successful result, finalize the deduction.

If the operation fails, release the reservation or refund the deducted allowance according to the existing credit policy.

Do not allow the mobile application to directly modify its credit balance.

---

# 9. Additional Credit Packages

Implement one-time consumable credit purchases through RevenueCat.

Use these initial products and pricing targets.

| Package | Price target | Credits | Price per credit |
|---|---:|---:|---:|
| Small | $1.99 | 5 | $0.398 |
| Medium | $4.99 | 15 | ~$0.333 |
| Large | $9.99 | 40 | ~$0.250 |

Suggested product identifiers:

- `credits_small`
- `credits_medium`
- `credits_large`

These identifiers should be configurable and documented.

These are one-time purchases, not recurring subscriptions.

Clearly distinguish credit packs from weekly and yearly plans.

Use the actual localized price returned by the store.

## 9.1 Consumable purchase processing

Use RevenueCat to process and track the consumable purchase.

However, the backend must grant the corresponding credits.

Implement the relevant RevenueCat `NON_RENEWING_PURCHASE` webhook flow.

For each completed credit-pack transaction:

1. Verify the webhook.
2. Identify the correct RevenueCat customer.
3. Map the purchased product to the configured credit allowance.
4. Validate the transaction and product.
5. Ensure the transaction has not already been processed.
6. Grant the corresponding credits atomically.
7. Record the transaction in the credit ledger.
8. Make the updated balance available to the application.

Do not grant credits based exclusively on a mobile purchase callback.

Use the backend as the authority for granting credits.

## 9.2 Top-up credit expiration

Use the following initial policy:

- Subscription credits expire at the end of their applicable billing period.
- Purchased top-up credits do not expire while the account remains active, subject to applicable platform and legal requirements.
- Top-up credits remain associated with the authenticated account.
- Purchasing a top-up does not activate a subscription.
- Subscription renewal does not erase purchased top-up credits.

When spending credits, use the subscription credits closest to expiration first.

Preserve remaining top-up credits.

## 9.3 Refunds and reversals

Handle relevant RevenueCat refund and cancellation events for consumable purchases.

When a credit pack is refunded or reversed:

- Determine the corresponding transaction.
- Avoid duplicate refund processing.
- Reverse remaining credits where possible.
- Record the financial and credit-ledger adjustment.
- Handle already-consumed credits through an explicit and consistent policy.
- Do not silently modify unrelated balances.

Document the handling of refunds when purchased credits have already been spent.

---

# 10. Server-Managed Credit Ledger

Inspect the existing Neon PostgreSQL schema.

Extend existing tables where appropriate.

Do not introduce duplicate billing or credit systems.

The ledger should be capable of representing:

- Trial grants.
- Weekly subscription grants.
- Annual-plan monthly grants.
- Credit deductions.
- Credit reservations.
- Credit releases.
- Purchased top-ups.
- Refund adjustments.
- Administrative adjustments, if already supported by the existing architecture.

Each transaction should retain appropriate information:

- Authenticated user ID.
- Transaction ID or related source reference.
- Operation type.
- Credit amount.
- Remaining balance when appropriate.
- Source of credits.
- Billing-period identifier, when applicable.
- Creation timestamp.
- Expiration timestamp, if applicable.
- Processing status.
- Related incident or AI operation.

Use appropriate unique constraints to prevent duplicate grants and deductions.

Make the balance reconstructable from ledger entries.

Use database transactions for all balance-affecting operations.

Never rely only on a mutable frontend balance or an unprotected balance field.

If a balance is cached for performance, it must be reconcilable against the ledger.

---

# 11. RevenueCat Webhooks and Backend Synchronization

Create or extend the existing backend webhook endpoint for RevenueCat.

Use the official webhook integration.

Support relevant events including:

- `INITIAL_PURCHASE`
- `RENEWAL`
- `CANCELLATION`
- `UNCANCELLATION`
- `EXPIRATION`
- `BILLING_ISSUE`
- `PRODUCT_CHANGE`
- `NON_RENEWING_PURCHASE`
- Relevant refund and reversal events.

Verify webhook authenticity through the configured RevenueCat webhook authorization mechanism and, where configured, signature verification.

Keep all webhook secrets on the backend.

Implement:

- Event deduplication using RevenueCat event identifiers.
- Transaction-safe state updates.
- Idempotent processing.
- Safe retry behavior.
- Appropriate logging without sensitive information.
- Fast webhook acknowledgment.
- Asynchronous processing for more expensive work.

Never grant subscription access based on an unverified webhook.

Never grant credits twice because RevenueCat retries a webhook.

Maintain a consistent record of subscription status and billing events.

Use RevenueCat's current official event documentation when implementing event semantics.

---

# 12. Backend Subscription Verification

The backend must be the authority for AI-processing access and credit deductions.

Use RevenueCat webhooks and appropriate server-side RevenueCat APIs to synchronize and verify subscription state.

The mobile client may read CustomerInfo to update the user interface, but protected backend endpoints must independently validate entitlement and credit availability.

Implement or extend suitable backend operations for:

- Getting the current subscription status.
- Getting the AI-credit balance.
- Getting relevant credit-expiration information.
- Checking trial eligibility.
- Claiming the free trial.
- Reserving credits for AI processing.
- Finalizing a successful operation.
- Releasing credits after failed processing.
- Synchronizing purchase information.
- Applying top-up grants.
- Retrieving purchase and credit history.

Use the existing API conventions and authorization mechanism.

Never trust a user-provided product ID, entitlement, credit amount, or account identifier without backend validation.

---

# 13. User Experience When Credits Run Out

When the user has no AI credits remaining, the application should preserve a useful experience.

Suppose a yearly subscriber has used all 30 credits in the current monthly period.

The application should:

1. Allow the user to create a new incident.
2. Allow recording or uploading supported evidence.
3. Preserve the incident securely.
4. Continue showing existing reports and saved evidence.
5. Keep emergency and essential safety functionality accessible.
6. Explain that the current AI-credit allowance has been exhausted.
7. Show the next applicable reset date when available.
8. Present two clear options.

**Option 1: Wait for the next reset**

Explain when the next subscription allowance becomes available.

**Option 2: Purchase additional credits**

Show the available one-time credit packages.

Do not hide the wait option or misrepresent top-ups as subscriptions.

Do not delete evidence or reports because the user has exhausted their allowance.

Do not force a subscription purchase simply to access existing saved content.

## Credit balance UI

Show the user:

- Current available credits.
- Subscription plan.
- Active subscription status.
- Next reset date, where applicable.
- Purchased top-up credits.
- Recent credit usage, when useful.

Explain the difference between subscription credits and purchased credits.

Do not show confusing or misleading balances.

---

# 14. Subscription Management and Restoration

Implement the required purchase-management functionality.

Users must be able to:

- Restore purchases.
- View their current subscription.
- Understand their renewal status.
- Access the relevant platform subscription-management screen.
- Cancel through the appropriate App Store or Google Play account settings.
- See the applicable billing period.

Use RevenueCat's supported restore-purchases functionality.

Use the stable Clerk App User ID so purchase restoration and consumable history remain associated with the correct authenticated account.

Do not assume the same cancellation method applies to every purchase platform.

Use platform-appropriate management destinations.

Consider using RevenueCat Customer Center where compatible with the application's UX and current SDK.

Do not promise that an application-side cancellation button can directly cancel every platform subscription.

---

# 15. Fair-Use and Cost Management

Protect operating costs without creating arbitrary restrictions.

Track where possible:

- AI processing cost per incident.
- Average video duration and file size.
- Credits consumed per operation.
- Model input and output usage.
- Failed jobs and retries.
- RevenueCat subscription events.
- Renewal and cancellation behavior.
- Top-up purchase patterns.
- Refunds.
- Unusually high usage.

Use clear backend configuration for credit costs and allowances.

Do not promise unlimited AI processing.

Do not allow a frontend modification to bypass credit controls.

Use actual processing metrics to evaluate whether the proposed allowances are economically sustainable.

Keep emergency information, recording, evidence preservation, and access to existing reports independent of AI credit availability.

---

# 16. Environment Variables and Dashboard Setup

Inspect the actual configuration and add only the variables required.

Expected public client configuration may include:

- iOS RevenueCat public SDK key.
- Android RevenueCat public SDK key.

Expected backend-only configuration may include:

- RevenueCat secret API key, if required by the chosen server-side verification flow.
- RevenueCat webhook authorization secret.
- RevenueCat webhook signing secret, if HMAC verification is enabled.

Never expose backend secrets through `EXPO_PUBLIC_` variables.

Use the correct environment separation for development, preview, and production.

Document how the RevenueCat dashboard should be configured.

## Required manual RevenueCat configuration

The implementation must include a checklist describing:

1. Create or select the RevenueCat project.
2. Connect the iOS App Store application.
3. Connect the Android Google Play application.
4. Configure subscription products and store product IDs.
5. Configure consumable credit products.
6. Create the `premium` entitlement.
7. Attach weekly and yearly subscription products to the entitlement.
8. Create the default offering.
9. Add weekly and annual packages.
10. Configure the RevenueCat Paywall.
11. Configure the webhook URL and authorization secret.
12. Configure any required platform server notifications.
13. Set localized store prices.
14. Configure sandbox and production environments.
15. Test purchases and refunds in the appropriate environments.

Do not claim that the external RevenueCat dashboard or store configuration has been completed unless you actually have access and have verified it.

If external configuration is required, implement the code integration and give me the exact remaining dashboard steps.

---

# 17. Testing Requirements

Use the project's existing testing framework.

Do not require actual paid purchases in the normal automated test suite.

At minimum, test the following.

## Free trial

- Eligible account receives exactly one free complete analysis.
- Trial is not granted twice across devices.
- Trial cannot be claimed concurrently twice.
- Failed analysis does not incorrectly consume the trial.
- Trial cannot be recreated after successful completion.
- Trial does not automatically convert to a paid subscription.

## Subscriptions

- Weekly purchase unlocks the correct entitlement.
- Yearly purchase unlocks the correct entitlement.
- Correct allowance is granted.
- Cancellation retains access until expiration.
- Expiration revokes protected paid AI access.
- Billing issue and grace-period handling are correct.
- Restoration works.
- Account switching does not leak purchases or credits.

## Credit ledger

- Standard analysis consumes one credit.
- Longer analysis uses the configured cost tier.
- Enhanced report generation consumes the configured additional cost.
- Insufficient balance prevents paid processing.
- Failed jobs release or refund reservations correctly.
- Duplicate jobs do not double-charge.
- Weekly renewal grants 10 credits exactly once.
- Yearly monthly refresh grants 30 credits exactly once.
- Unused subscription credits expire correctly.
- Top-up credits do not expire under the configured policy.
- Subscription credits are spent before top-up credits.
- Refunds and reversals are handled safely.

## Consumable purchases

- Small pack grants 5 credits.
- Medium pack grants 15 credits.
- Large pack grants 40 credits.
- A repeated webhook does not grant credits twice.
- Invalid or unauthenticated purchases do not grant credits.
- Refunded transactions are reconciled.

## Access and safety

- Recording remains available when credits are exhausted.
- Existing reports remain accessible.
- Existing evidence remains accessible.
- Essential emergency functionality remains available.
- Unauthorized users cannot modify another user's credit balance.
- Client-side entitlement manipulation cannot unlock backend AI operations.

## UI and restoration

- Paywall displays the current RevenueCat offering.
- Store-localized prices are displayed correctly.
- Weekly and yearly plans are both visible.
- Purchase cancellation returns gracefully.
- Restore purchases works.
- Subscription management is accessible.
- Missing offerings and provider failures are handled safely.

Run relevant automated tests, type checks, linting, and build or validation commands supported by the project.

Fix the issues introduced by your implementation.

---

# 18. Implementation Rules

- Inspect the current codebase before coding.
- Use RevenueCat as the purchase and paywall provider.
- Use Clerk as the existing authentication provider.
- Keep Neon PostgreSQL as the existing persistent database.
- Use Inngest where background processing or scheduled work is needed.
- Keep the AI-credit ledger on the backend.
- Follow existing code conventions.
- Avoid duplicate payment or subscription logic.
- Never trust frontend balances or entitlement flags.
- Never expose RevenueCat secret credentials.
- Do not hardcode localized store prices.
- Preserve existing incident and evidence functionality.
- Do not charge for failed or duplicated operations.
- Do not lock access to previously generated reports.
- Do not block essential safety functionality.
- Do not implement fake purchases as production functionality.
- Do not stop after producing an implementation plan.

# 19. Definition of Done

The implementation is complete when:

1. RevenueCat is integrated into the Expo mobile application.
2. RevenueCat Paywalls are functional.
3. Weekly and yearly subscription products are integrated.
4. The one-analysis free trial works server-side.
5. Subscription entitlement status is synchronized.
6. AI credits are maintained in a secure backend ledger.
7. Weekly and yearly allowance rules work correctly.
8. AI processing consumes the correct number of credits.
9. Failed jobs and retries do not create duplicate charges.
10. Credit top-ups work through RevenueCat consumable purchases.
11. Top-up credits are granted by the backend through verified purchase events.
12. Refunds and reversals are handled safely.
13. Users can restore purchases and manage subscriptions.
14. Users can see their plan, available credits, and reset information.
15. Users can continue recording and accessing saved evidence when credits run out.
16. Subscription and credit controls cannot be bypassed through the mobile client.
17. Tests and build validations have been executed.
18. Existing Steps 4, 5, 6, and 7 remain functional.

# 20. Final Deliverables

After implementation, provide a concise report covering:

1. Existing monetization functionality discovered.
2. RevenueCat integration details.
3. Products, offerings, and entitlement configuration.
4. How Clerk accounts are associated with RevenueCat customers.
5. Free-trial implementation.
6. Credit ledger and allowance calculations.
7. Weekly and annual reset implementation.
8. Consumable top-up and webhook processing.
9. Refund and failure handling.
10. UI and screens added or modified.
11. Database changes and migrations.
12. Environment variables required.
13. RevenueCat and App Store / Google Play dashboard configuration still required.
14. Tests, type checks, linting, and build commands executed.
15. Remaining blockers or production-readiness limitations.

**Final objective:** Deliver a complete, secure, tested monetization system for Chameleon AI, using RevenueCat for subscriptions and paywalls, while the application's backend remains the single source of truth for trial eligibility, AI-credit balances, consumption, and financial adjustments.
