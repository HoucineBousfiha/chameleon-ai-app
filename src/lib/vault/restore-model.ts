import type { AppLanguage } from "@/i18n/languages";
import type {
  EvidenceKind,
  EvidenceOrigin,
  IncidentType,
  OccurredAtSource,
} from "@/lib/incidents/model";
import { isAppLanguage } from "@/i18n/languages";
import {
  EVIDENCE_KINDS,
  INCIDENT_TYPES,
  isEvidenceOrigin,
  isOccurredAtSource,
} from "@/lib/incidents/model";

// What a new device receives to restore a person's incidents: metadata
// and, per file, what's needed to download and open the encrypted copy.
// No key that opens anything: wrapped keys need the person's keyring.
// Shared by the app and the API (no React Native imports).

export type RestorableEvidence = {
  id: string;
  kind: EvidenceKind;
  mime: string;
  sizeBytes: number;
  durationMs: number | null;
  width: number | null;
  height: number | null;
  hasAudio: boolean | null;
  sha256: string;
  capturedAt: string;
  origin: EvidenceOrigin;
  keyId: string;
  wrappedKey: string;
  cipherSha256: string;
  cipherSize: number;
};

export type RestorableIncident = {
  id: string;
  type: IncidentType | null;
  description: string | null;
  occurredAt: string;
  occurredAtSource: OccurredAtSource;
  city: string | null;
  language: AppLanguage;
  analysisRequested: boolean;
  evidence: RestorableEvidence[];
};

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const str = (v: unknown) => typeof v === "string";
const num = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const numOrNull = (v: unknown) => v === null || num(v);

function isEvidence(v: unknown): v is RestorableEvidence {
  return (
    isObject(v) &&
    str(v.id) &&
    EVIDENCE_KINDS.includes(v.kind as EvidenceKind) &&
    str(v.mime) &&
    num(v.sizeBytes) &&
    numOrNull(v.durationMs) &&
    numOrNull(v.width) &&
    numOrNull(v.height) &&
    (v.hasAudio === null || typeof v.hasAudio === "boolean") &&
    str(v.sha256) &&
    str(v.capturedAt) &&
    str(v.keyId) &&
    str(v.wrappedKey) &&
    str(v.cipherSha256) &&
    num(v.cipherSize)
  );
}

export function parseRestorable(v: unknown): RestorableIncident[] | null {
  if (!isObject(v) || !Array.isArray(v.incidents)) return null;
  const ok = v.incidents.every(
    (i) =>
      isObject(i) &&
      str(i.id) &&
      (i.type === null || INCIDENT_TYPES.includes(i.type as IncidentType)) &&
      (i.description === null || str(i.description)) &&
      str(i.occurredAt) &&
      (i.city === null || str(i.city)) &&
      isAppLanguage(i.language) &&
      typeof i.analysisRequested === "boolean" &&
      Array.isArray(i.evidence) &&
      i.evidence.every(isEvidence),
  );
  if (!ok) return null;
  // Servers before library imports don't send an origin: recorded in the
  // app; before "When it happened", no time source: the evidence's.
  return (v.incidents as RestorableIncident[]).map((i) => ({
    ...i,
    occurredAtSource: isOccurredAtSource(i.occurredAtSource)
      ? i.occurredAtSource
      : "evidence",
    evidence: i.evidence.map((e) => ({
      ...e,
      origin: isEvidenceOrigin(e.origin) ? e.origin : "camera",
    })),
  }));
}
