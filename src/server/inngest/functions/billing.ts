// Billing in the background (PLAN.md Phase 11): RevenueCat events, and a
// sweep (hourly) that keeps every account in step with the clock (expired
// credits written off, yearly subscribers' monthly credits granted,
// reservations of lost runs settled). Each step is idempotent, so retries
// never grant or charge twice.

import { analysisRunStatus, billingDeps } from "@/server/billing/live";
import { sweepBilling } from "@/server/billing/service";
import { parseEvent, processEvent, type RcEvent } from "@/server/billing/webhook";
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
      const p = (row?.payload ?? {}) as Record<string, unknown>;
      // Rebuilt from the verified, stored delivery.
      const parsed: RcEvent | null = row
        ? parseEvent({
            event: {
              id: row.id,
              type: row.type,
              app_user_id: p.appUserId,
              original_app_user_id: p.originalAppUserId,
              aliases: p.aliases,
              product_id: row.productId,
              transaction_id: row.transactionId,
              environment: row.environment,
              store: p.store,
              cancel_reason: p.cancelReason,
              purchased_at_ms: typeof p.purchasedAt === "string" ? Date.parse(p.purchasedAt) : null,
              event_timestamp_ms: row.eventAt?.getTime() ?? null,
              transferred_from: p.transferredFrom,
              transferred_to: p.transferredTo,
            },
          })
        : null;
      if (!parsed) return { status: "ignored" as const, outcome: "unreadable" };
      const outcome = await processEvent(deps, parsed);
      await deps.store.markEvent(eventId, outcome.status, outcome.outcome, new Date());
      return outcome;
    });
    logger.info("RevenueCat event", { type: stored.type, ...result });
    return result;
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
