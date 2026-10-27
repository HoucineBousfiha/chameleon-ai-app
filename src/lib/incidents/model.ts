// The incident vocabulary, shared by the app and the server (event catalog,
// Inngest functions). No React Native imports here.

/** PLAN.md: six curated types plus "Not sure / Other" (a hint the AI may revise). */
export const INCIDENT_TYPES = [
  "accident",
  "theft",
  "scam",
  "harassment",
  "dispute",
  "property_damage",
  "other",
] as const;
export type IncidentType = (typeof INCIDENT_TYPES)[number];

export const EVIDENCE_KINDS = ["video", "photo", "voice"] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

/** Fields a draft edit can change; reported to Inngest by name, never by content. */
export const INCIDENT_FIELDS = ["type", "description", "location"] as const;
export type IncidentField = (typeof INCIDENT_FIELDS)[number];

export const DESCRIPTION_MAX_LENGTH = 500;
/** Voice notes are short accounts; long statements belong in the description or a video. */
export const VOICE_NOTE_MAX_SECONDS = 120;

export function isIncidentType(value: unknown): value is IncidentType {
  return INCIDENT_TYPES.includes(value as IncidentType);
}
