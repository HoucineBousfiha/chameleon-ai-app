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

/**
 * Where a piece of evidence came from, and so what its time means:
 * - camera: recorded in the app; its time is the device clock at capture.
 * - library: added from the device's photo library; its time is the one
 *   stored in the file (photo EXIF, video creation date).
 * - library_undated: added from the library without a date in the file;
 *   its time is only when it was added, never when it was taken.
 */
export const EVIDENCE_ORIGINS = [
  "camera",
  "library",
  "library_undated",
] as const;
export type EvidenceOrigin = (typeof EVIDENCE_ORIGINS)[number];

export function isEvidenceOrigin(value: unknown): value is EvidenceOrigin {
  return EVIDENCE_ORIGINS.includes(value as EvidenceOrigin);
}

/** Whether the evidence's time says when it was taken. */
export const isDated = (origin: EvidenceOrigin | null | undefined) =>
  origin !== "library_undated";

/** Videos added from the library: longer ones are long recordings, not an incident. */
export const IMPORT_VIDEO_MAX_SECONDS = 5 * 60;

/**
 * What an incident's start time (occurredAt) comes from:
 * - evidence: the earliest dated capture (the device clock, or the date in
 *   a gallery file); for undated gallery files only, when they were added.
 * - person: the person set it by hand ("When it happened"). It's their
 *   account, never a capture time, and new evidence doesn't move it.
 */
export const OCCURRED_AT_SOURCES = ["evidence", "person"] as const;
export type OccurredAtSource = (typeof OCCURRED_AT_SOURCES)[number];

export function isOccurredAtSource(value: unknown): value is OccurredAtSource {
  return OCCURRED_AT_SOURCES.includes(value as OccurredAtSource);
}

/** Fields a draft edit can change; reported to Inngest by name, never by content. */
export const INCIDENT_FIELDS = [
  "type",
  "description",
  "location",
  "time",
] as const;
export type IncidentField = (typeof INCIDENT_FIELDS)[number];

export const DESCRIPTION_MAX_LENGTH = 500;
/** Voice notes are short accounts; long statements belong in the description or a video. */
export const VOICE_NOTE_MAX_SECONDS = 120;

export function isIncidentType(value: unknown): value is IncidentType {
  return INCIDENT_TYPES.includes(value as IncidentType);
}
