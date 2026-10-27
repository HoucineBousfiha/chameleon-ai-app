// Incident activity reported by the app. The phone is the source of truth
// until upload (PLAN.md Phase 6); these runs record what happened, once each:
// - one-off facts (a draft, a piece of evidence, a deletion) are idempotent
//   per record id, so a resent event never runs twice;
// - edits are debounced per incident: a burst of changes runs once, with the
//   latest revision.
// None of these events carries evidence content, text or coordinates.

import { appEvent, inngest } from "@/server/inngest/client";

export const incidentDraftCreated = inngest.createFunction(
  {
    id: "incident-draft-created",
    name: "Incident: draft created",
    triggers: appEvent("app/incident.draft-created"),
    idempotency: "event.data.incidentId",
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
    idempotency: "event.data.evidenceId",
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const {
        installId,
        incidentId,
        evidenceId,
        kind,
        sizeBytes,
        durationMs,
        hasAudio,
        replacedEvidenceId,
      } = event.data;
      const sizeMb = Math.round((sizeBytes / 1_000_000) * 10) / 10;
      logger.info("Evidence captured on device", {
        installId,
        incidentId,
        evidenceId,
        kind,
        sizeMb,
        durationMs,
        hasAudio,
        replacedEvidenceId,
      });
      return {
        incidentId,
        evidenceId,
        kind,
        sizeMb,
        durationMs,
        hasAudio,
        replacedEvidenceId,
      };
    });
  },
);

export const incidentUpdated = inngest.createFunction(
  {
    id: "incident-updated",
    name: "Incident: details updated",
    triggers: appEvent("app/incident.updated"),
    // Typing, picking a type and adding a place in quick succession: one run,
    // with the last event (highest revision). Never wait more than a minute.
    debounce: { key: "event.data.incidentId", period: "5s", timeout: "1m" },
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const {
        installId,
        incidentId,
        revision,
        changed,
        type,
        hasDescription,
        descriptionLength,
        hasLocation,
      } = event.data;
      logger.info("Incident details updated on device", {
        installId,
        incidentId,
        revision,
        changed,
        type,
        hasDescription,
        descriptionLength,
        hasLocation,
      });
      return {
        incidentId,
        revision,
        changed,
        type,
        hasDescription,
        descriptionLength,
        hasLocation,
      };
    });
  },
);

export const incidentEvidenceDeleted = inngest.createFunction(
  {
    id: "incident-evidence-deleted",
    name: "Incident: evidence deleted",
    triggers: appEvent("app/incident.evidence-deleted"),
    idempotency: "event.data.evidenceId",
  },
  async ({ event, step, logger }) => {
    return step.run("record", () => {
      const { installId, incidentId, evidenceId, kind } = event.data;
      logger.info("Evidence deleted on device", {
        installId,
        incidentId,
        evidenceId,
        kind,
      });
      return { incidentId, evidenceId, kind };
    });
  },
);

export const incidentDeleted = inngest.createFunction(
  {
    id: "incident-deleted",
    name: "Incident: deleted",
    triggers: appEvent("app/incident.deleted"),
    idempotency: "event.data.incidentId",
  },
  async ({ event, step, logger }) => {
    // Phase 6 adds a step here deleting any uploaded copies (Neon + ImageKit).
    return step.run("record", () => {
      const { installId, incidentId, evidenceCount } = event.data;
      logger.info("Incident deleted on device", {
        installId,
        incidentId,
        evidenceCount,
      });
      return { incidentId, evidenceCount };
    });
  },
);

export const incidentFunctions = [
  incidentDraftCreated,
  incidentEvidenceCaptured,
  incidentUpdated,
  incidentEvidenceDeleted,
  incidentDeleted,
];
