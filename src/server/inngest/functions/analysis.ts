// Steps 4–5 in the background: one run per incident and analysis version
// (src/server/analysis/pipeline.ts). Retries go step by step; duplicate
// events and retried runs reuse finished steps, so nothing is uploaded,
// analysed, stored or charged twice. The run's payment (reserved when it was
// queued) is captured once the report is ready and given back if the run
// fails, is superseded or its incident is deleted (src/server/billing). A run that fails
// leaves the incident "failed" with a reason, never stuck: the person can
// start it again. The workflow ends at the report: no guidance is queued.
// Keys released for a run and its Gemini copies never outlive it.

import { runAnalysisPipeline } from "@/server/analysis/pipeline";
import { billingDeps } from "@/server/billing/live";
import { chargeIdOf, settleOperation } from "@/server/billing/service";
import { liveDeps, releaseGeminiCopies } from "@/server/analysis/live";
import { deleteGeminiFile } from "@/server/gemini";
import { deleteFolder } from "@/server/imagekit";
import { drizzleStore } from "@/server/incidents/drizzle-store";
import { evidenceFolder } from "@/server/incidents/service";
import {
  analysisRequested,
  incidentDeletionRequested,
} from "@/server/inngest/analysis-events";
import { inngest } from "@/server/inngest/client";

export const incidentAnalysisRequested = inngest.createFunction(
  {
    id: "incident-analysis-requested",
    name: "Incident: analyse and build report",
    triggers: analysisRequested,
    idempotency: "event.data.runKey",
    // One run at a time per incident.
    concurrency: { key: "event.data.incidentId", limit: 1 },
    retries: 3,
    onFailure: async ({ event, step }) => {
      const { incidentId, version } = event.data.event.data;
      if (typeof version !== "number") return;
      // A run that crashed still gives back its keys and Gemini copies.
      await step.run("release-evidence", async () => {
        await drizzleStore.deleteKeyGrants({ incidentId, version });
        await releaseGeminiCopies(incidentId);
      });
      await step.sendEvent("notify", {
        id: `push-report_failed-${incidentId}-v${version}`,
        name: "push/notify.requested",
        data: { userId: event.data.event.data.userId, kind: "report_failed", incidentId },
      });
      await step.run("release-payment", () =>
        settleOperation(billingDeps(), chargeIdOf(incidentId, version), {
          success: false,
          reason: "failed",
        }),
      );
      await step.run("mark-failed", async () => {
        const now = new Date().toISOString();
        await drizzleStore.updateAnalysis(incidentId, version, {
          status: "failed",
          failure: "unknown",
          completedAt: now,
        });
        await drizzleStore.setStatus(
          incidentId,
          version,
          "failed",
          "unknown",
          now,
        );
      });
    },
  },
  async ({ event, step, logger }) => {
    const { userId, incidentId, version } = event.data;
    // Requests queued before evidence upload existed carry no version:
    // nothing on the server to analyse. The app sends them again.
    if (typeof version !== "number") {
      return { outcome: "skipped", reason: "legacy-request" };
    }
    const result = await runAnalysisPipeline(
      { userId, incidentId, version },
      (id, fn) => step.run(id, fn) as never,
      liveDeps(),
    );
    // Paid only for a delivered report. A run that finished earlier was
    // settled then.
    if (!(result.outcome === "skipped" && result.reason === "already-finished")) {
      await step.run("settle-payment", () =>
        settleOperation(
          billingDeps(),
          chargeIdOf(incidentId, version),
          result.outcome === "ready"
            ? { success: true }
            : {
                success: false,
                reason: result.outcome === "failed" ? result.failure : result.reason,
              },
        ),
      );
    }
    logger.info("Incident analysis", { incidentId, version, ...result });
    // The person may have left the app: tell their devices.
    if (result.outcome !== "skipped") {
      const kind =
        result.outcome === "failed"
          ? "report_failed"
          : version > 1
            ? "report_updated"
            : "report_ready";
      await step.sendEvent("notify", {
        id: `push-${kind}-${incidentId}-v${version}`,
        name: "push/notify.requested",
        data: { userId, kind, incidentId },
      });
    }
    return result;
  },
);

/** Deletes an incident's server copy: Gemini files, ImageKit folder, rows. */
export const incidentDeletion = inngest.createFunction(
  {
    id: "incident-delete",
    name: "Incident: delete server copy",
    triggers: incidentDeletionRequested,
    idempotency: "event.data.incidentId",
    concurrency: { key: "event.data.incidentId", limit: 1 },
  },
  async ({ event, step }) => {
    const { userId, incidentId } = event.data;
    const files = await step.run("list-gemini-files", () =>
      drizzleStore.geminiFiles({ incidentId }),
    );
    await step.run("delete-gemini-files", async () => {
      for (const name of files) await deleteGeminiFile(name);
    });
    await step.run("delete-evidence-files", () =>
      deleteFolder(evidenceFolder(userId, incidentId)),
    );
    const rows = await step.run("delete-rows", () =>
      drizzleStore.deleteIncidents({ incidentId }),
    );
    return { incidentId, rows, geminiFiles: files.length };
  },
);

/**
 * No key outlives its analysis: every 15 minutes, grants past their expiry
 * (a run that never started or was abandoned) are deleted.
 */
export const sweepKeyGrants = inngest.createFunction(
  {
    id: "evidence-key-grants-sweep",
    name: "Evidence: delete expired key grants",
    triggers: [{ cron: "*/15 * * * *" }],
  },
  async ({ step }) => {
    const deleted = await step.run("delete-expired", () =>
      drizzleStore.deleteKeyGrants({ expiredBefore: new Date().toISOString() }),
    );
    return { deleted };
  },
);

export const analysisFunctions = [
  incidentAnalysisRequested,
  incidentDeletion,
  sweepKeyGrants,
];
