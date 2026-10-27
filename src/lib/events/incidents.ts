import { track } from "@/lib/events/track";
import type { Capture, SavedEvidence } from "@/lib/incidents/repository";

// Incident capture, as Inngest events. Metadata only: no file, no location,
// nothing from inside the evidence.

export function trackCaptureSaved(capture: Capture, saved: SavedEvidence) {
  if (saved.isNewIncident) {
    track("app/incident.draft-created", {
      incidentId: saved.incidentId,
      firstEvidence: capture.kind,
    });
  }
  track("app/incident.evidence-captured", {
    incidentId: saved.incidentId,
    kind: capture.kind,
    sizeBytes: saved.sizeBytes,
    durationMs:
      capture.durationMs == null ? null : Math.round(capture.durationMs),
    hasAudio: capture.hasAudio ?? null,
  });
}
