// Steps 6–7 in the background: the guidance plan (one run per incident and
// plan version) and written documents (one run per document generation).
// Retries go step by step; a run that fails leaves a reason, never a
// spinner: the previous plan or document stays usable. Each run's payment
// (reserved when it was queued) is captured once it's delivered and given
// back if it fails or is superseded (src/server/billing).

import { runDocumentPipeline } from "@/server/guidance/documents";
import { drizzleGuidanceStore } from "@/server/guidance/drizzle-store";
import { documentDeps, guidanceDeps } from "@/server/guidance/live";
import { runGuidancePipeline } from "@/server/guidance/pipeline";
import { billingDeps } from "@/server/billing/live";
import {
  documentChargeIdOf,
  guidanceChargeIdOf,
  settleOperation,
} from "@/server/billing/service";
import { inngest } from "@/server/inngest/client";
import {
  documentRequested,
  guidanceRequested,
} from "@/server/inngest/guidance-events";

export const incidentGuidanceRequested = inngest.createFunction(
  {
    id: "incident-guidance-requested",
    name: "Incident: build guidance plan",
    triggers: guidanceRequested,
    idempotency: "event.data.runKey",
    concurrency: { key: "event.data.incidentId", limit: 1 },
    retries: 2,
    onFailure: async ({ event, step }) => {
      const { incidentId, version } = event.data.event.data;
      await step.run("release-payment", () =>
        settleOperation(billingDeps(), guidanceChargeIdOf(incidentId, version), {
          success: false,
          reason: "failed",
        }),
      );
      await step.run("mark-failed", async () => {
        const now = new Date().toISOString();
        await drizzleGuidanceStore.failPlan(incidentId, version, "unknown", now);
        await drizzleGuidanceStore.setPlanStatus(
          incidentId,
          version,
          { status: "failed", stage: null, failure: "unknown" },
          now,
        );
      });
    },
  },
  async ({ event, step, logger }) => {
    const { userId, incidentId, version } = event.data;
    const result = await runGuidancePipeline(
      { userId, incidentId, version },
      (id, fn) => step.run(id, fn) as never,
      guidanceDeps(),
    );
    // Paid only for a delivered plan. A run that finished earlier was settled then.
    if (!(result.outcome === "skipped" && result.reason === "already-finished")) {
      await step.run("settle-payment", () =>
        settleOperation(
          billingDeps(),
          guidanceChargeIdOf(incidentId, version),
          result.outcome === "ready"
            ? { success: true }
            : {
                success: false,
                reason: result.outcome === "failed" ? result.failure : result.reason,
              },
        ),
      );
    }
    logger.info("Incident guidance", { incidentId, version, ...result });
    if (result.outcome !== "skipped") {
      const kind = result.outcome === "ready" ? "plan_ready" : "plan_failed";
      await step.sendEvent("notify", {
        id: `push-${kind}-${incidentId}-g${version}`,
        name: "push/notify.requested",
        data: { userId, kind, incidentId },
      });
    }
    return result;
  },
);

export const incidentDocumentRequested = inngest.createFunction(
  {
    id: "incident-document-requested",
    name: "Incident: prepare document",
    triggers: documentRequested,
    idempotency: "event.data.runKey",
    concurrency: { key: "event.data.incidentId", limit: 2 },
    retries: 2,
    onFailure: async ({ event, step }) => {
      const { incidentId, kind, generation } = event.data.event.data;
      await step.run("release-payment", () =>
        settleOperation(billingDeps(), documentChargeIdOf(incidentId, kind, generation), {
          success: false,
          reason: "failed",
        }),
      );
      await step.run("mark-failed", () =>
        drizzleGuidanceStore.saveDocument(
          incidentId,
          kind,
          generation,
          { status: "failed", failure: "ai_unavailable" },
          new Date().toISOString(),
        ),
      );
    },
  },
  async ({ event, step, logger }) => {
    const { userId, incidentId, kind, generation, language } = event.data;
    const result = await runDocumentPipeline(
      { userId, incidentId, kind, generation, language },
      (id, fn) => step.run(id, fn) as never,
      documentDeps(),
    );
    // Paid only for a written document; a skipped one (replaced by a newer
    // request, or its incident gone) gives its credits back.
    await step.run("settle-payment", () =>
      settleOperation(
        billingDeps(),
        documentChargeIdOf(incidentId, kind, generation),
        result.outcome === "ready"
          ? { success: true }
          : { success: false, reason: result.outcome },
      ),
    );
    logger.info("Incident document", { incidentId, kind, ...result });
    if (result.outcome !== "skipped") {
      const pushKind = result.outcome === "ready" ? "document_ready" : "document_failed";
      await step.sendEvent("notify", {
        id: `push-${pushKind}-${incidentId}-${kind}-g${generation}`,
        name: "push/notify.requested",
        data: { userId, kind: pushKind, incidentId, documentKind: kind },
      });
    }
    return result;
  },
);

export const guidanceFunctions = [
  incidentGuidanceRequested,
  incidentDocumentRequested,
];
