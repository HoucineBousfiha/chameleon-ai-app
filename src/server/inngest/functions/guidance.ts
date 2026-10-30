// Steps 6–7 in the background: the guidance plan (one run per incident and
// plan version) and written documents (one run per document generation).
// Retries go step by step; a run that fails leaves a reason, never a
// spinner: the previous plan or document stays usable.

import { runDocumentPipeline } from "@/server/guidance/documents";
import { drizzleGuidanceStore } from "@/server/guidance/drizzle-store";
import { documentDeps, guidanceDeps } from "@/server/guidance/live";
import { runGuidancePipeline } from "@/server/guidance/pipeline";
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
