// Billing in the background (PLAN.md Phase 11): RevenueCat events, and a
// sweep (hourly) that keeps every account in step with the clock (expired
// credits written off, yearly subscribers' monthly credits granted,
// reservations of lost runs settled). Each step is idempotent, so retries
// never grant or charge twice.

import { analysisRunStatus, billingDeps } from "@/server/billing/live";
import { sweepBilling } from "@/server/billing/service";
import { receiptKind, sendBillingEmail } from "@/server/billing/receipts";
import { eventFromRecord, processEvent, type RcEvent } from "@/server/billing/webhook";
import { accountEmail } from "@/server/account";
import { openLink } from "@/server/app-links";
import { sendEmail } from "@/server/email/resend";
import { serverEnv } from "@/server/env";
import { Sentry } from "@/server/sentry";
import { revenueCatEventReceived } from "@/server/inngest/billing-events";
import { inngest } from "@/server/inngest/client";

export const revenueCatEvent = inngest.createFunction(
  {
    id: "billing-revenuecat-event",
    name: "Billing: apply RevenueCat event",
    triggers: revenueCatEventReceived,
    idempotency: "event.data.eventId",
    // One account's events one at a time, in arrival order.
    concurrency: { key: "event.data.userId", limit: 1 },
    retries: 5,
  },
  async ({ event, step, logger }) => {
    const { eventId } = event.data;
    const deps = billingDeps();
    const stored = await step.run("load", async () => {
      const row = await deps.store.getEvent(eventId);
      return row ? { status: row.status, type: row.type } : null;
    });
    if (!stored) return { outcome: "missing" };
    if (stored.status === "processed" || stored.status === "ignored") {
      return { outcome: "already-processed" };
    }
    const result = await step.run("apply", async () => {
      const row = await deps.store.getEvent(eventId);
      // Rebuilt from the verified, stored delivery.
      const parsed: RcEvent | null = row ? eventFromRecord(row) : null;
      if (!parsed) return { status: "ignored" as const, outcome: "unreadable" };
      const outcome = await processEvent(deps, parsed);
      await deps.store.markEvent(eventId, outcome.status, outcome.outcome, new Date());
      return outcome;
    });
    // A receipt or notice by email, once per event (Resend idempotency key
    // and this step's own memo). A failure to email never undoes the event.
    const email = await step.run("email", async () => {
      const row = await deps.store.getEvent(eventId);
      const parsed = row ? eventFromRecord(row) : null;
      const kind = parsed ? receiptKind(parsed, result) : null;
      if (!parsed || !kind) return "none";
      return sendBillingEmail(
        {
          accountEmail,
          language: (userId) => deps.store.language(userId),
          mailer: { send: sendEmail },
          assetsEndpoint: serverEnv("IMAGEKIT_URL_ENDPOINT"),
          openLink,
          // Development only (unset in production): all billing emails go here.
          testRecipient: process.env.EMAIL_TEST_RECIPIENT?.trim() || null,
        },
        parsed,
        kind,
      );
    });
    if (email.startsWith("rejected_")) {
      Sentry.captureMessage(`Billing email refused by Resend (${email})`, {
        level: "warning",
        tags: { feature: "billing-email" },
      });
    }
    logger.info("RevenueCat event", { type: stored.type, ...result, email });
    return { ...result, email };
  },
);

export const billingSweep = inngest.createFunction(
  {
    id: "billing-sweep",
    name: "Billing: expire credits, grant allowances, settle lost runs",
    triggers: [{ cron: "15 * * * *" }],
  },
  async ({ step }) =>
    step.run("sweep", () => sweepBilling(billingDeps(), analysisRunStatus)),
);

export const billingFunctions = [revenueCatEvent, billingSweep];
