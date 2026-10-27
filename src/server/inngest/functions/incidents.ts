// Local incident capture, as reported by the app. The evidence itself stays
// on the phone until upload (PLAN.md Phase 6); these runs log what was
// captured so the pipeline can be followed end to end.

import { appEvent, inngest } from "@/server/inngest/client";

export const incidentDraftCreated = inngest.createFunction(
  {
    id: "incident-draft-created",
    name: "Incident: draft created",
    triggers: appEvent("app/incident.draft-created"),
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, incidentId, firstEvidence, sentAt } = event.data;
      logger.info("Incident draft created on device", {
        installId,
        incidentId,
        firstEvidence,
        at: sentAt,
      });
      return { installId, incidentId, firstEvidence, at: sentAt };
    });
  },
);

export const incidentEvidenceCaptured = inngest.createFunction(
  {
    id: "incident-evidence-captured",
    name: "Incident: evidence captured",
    triggers: appEvent("app/incident.evidence-captured"),
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, incidentId, kind, sizeBytes, durationMs, hasAudio } =
        event.data;
      const sizeMb = Math.round((sizeBytes / 1_000_000) * 10) / 10;
      logger.info("Evidence captured on device", {
        installId,
        incidentId,
        kind,
        sizeMb,
        durationMs,
        hasAudio,
      });
      return { installId, incidentId, kind, sizeMb, durationMs, hasAudio };
    });
  },
);

export const incidentFunctions = [
  incidentDraftCreated,
  incidentEvidenceCaptured,
];
