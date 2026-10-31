import { track } from "@/lib/events/track";
import type { IncidentField } from "@/lib/incidents/model";
import type {
  Capture,
  EvidenceKind,
  IncidentDetail,
  SavedEvidence,
} from "@/lib/incidents/repository";

// Incident activity, as Inngest events. Metadata only: never a file, the
// description text or coordinates. Every event names the record it is about,
// so the Inngest functions can be idempotent per record.

export function trackCaptureSaved(capture: Capture, saved: SavedEvidence) {
  if (saved.isNewIncident) {
    track("app/incident.draft-created", {
      incidentId: saved.incidentId,
      firstEvidence: capture.kind,
    });
  }
  track("app/incident.evidence-captured", {
    incidentId: saved.incidentId,
    evidenceId: saved.evidenceId,
    kind: capture.kind,
    sizeBytes: saved.sizeBytes,
    durationMs:
      capture.durationMs == null ? null : Math.round(capture.durationMs),
    hasAudio: capture.hasAudio ?? null,
    replacedEvidenceId: saved.replacedEvidenceId,
    origin: capture.origin ?? "camera",
  });
}

/** After a committed edit: the incident's state at that revision. */
export function trackIncidentUpdated(
  incident: Pick<IncidentDetail, "id" | "type" | "description" | "location">,
  revision: number,
  changed: IncidentField[],
) {
  if (changed.length === 0) return;
  track("app/incident.updated", {
    incidentId: incident.id,
    revision,
    changed,
    type: incident.type,
    hasDescription: !!incident.description,
    descriptionLength: incident.description?.length ?? 0,
    hasLocation: incident.location !== null,
  });
}

export function trackEvidenceDeleted(
  incidentId: string,
  evidenceId: string,
  kind: EvidenceKind,
) {
  track("app/incident.evidence-deleted", { incidentId, evidenceId, kind });
}

export function trackIncidentDeleted(
  incidentId: string,
  evidenceCount: number,
) {
  track("app/incident.deleted", { incidentId, evidenceCount });
}
