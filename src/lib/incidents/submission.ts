// Sending an incident for analysis: the request and response shapes shared by
// the app (src/lib/incidents/analysis.ts) and the API routes. No React Native
// imports here.
//
// 1. POST /api/incidents/analysis: the incident's metadata and evidence list.
//    The server records them and answers with one signed upload per file it
//    doesn't have yet.
// 2. Each file goes straight from the phone to ImageKit (private, in the
//    person's own folder); media never passes through our API. What's
//    uploaded is the encrypted file the device stores (CHEV1): storage only
//    ever holds data nobody can read without the person's keys.
// 3. POST /api/incidents/:id/uploads: the server checks the stored file
//    (path, privacy, size) against what the phone said.
// 4. POST /api/incidents/:id/analyze: queues the analysis, with the data
//    keys of this incident's files for that run only (see
//    src/server/vault/grants.ts).
//
// Coordinates never leave the phone: only the city name and country codes.

import type { AppLanguage } from "@/i18n/languages";
import type {
  EvidenceKind,
  EvidenceOrigin,
  IncidentType,
  OccurredAtSource,
} from "@/lib/incidents/model";
import type { RegionHints } from "@/lib/region/resolve";
import type { ServerIncidentStatus } from "@/lib/reports/model";

export const MAX_EVIDENCE_ITEMS = 30;
export const MAX_EVIDENCE_BYTES = 300 * 1024 * 1024;

export type EvidenceManifestItem = {
  id: string;
  kind: EvidenceKind;
  mime: string;
  sizeBytes: number;
  durationMs: number | null;
  width: number | null;
  height: number | null;
  hasAudio: boolean | null;
  /** SHA-256 of the original, taken on the phone at capture (hex). */
  sha256: string;
  capturedAt: string;
  /** Recorded in the app or added from the library (what capturedAt means). */
  origin: EvidenceOrigin;
  encryption: "chev1";
  /** The encrypted file, as uploaded. */
  cipherSha256: string;
  cipherSize: number;
  /** The file's data key, sealed with the person's master key `keyId`. */
  keyId: string;
  wrappedKey: string;
};

/** POST /api/incidents/:id/analyze: one data key per file, for this run. */
export type StartAnalysisRequest = {
  keys: { evidenceId: string; key: string }[];
};

export type SubmissionRequest = {
  incidentId: string;
  type: IncidentType | null;
  description: string | null;
  occurredAt: string;
  /** Absent from older builds: the evidence's. */
  occurredAtSource?: OccurredAtSource;
  city: string | null;
  /** The app language: the report is written in it. */
  language: AppLanguage;
  /** Where the phone is, as country codes only (same as /api/region). */
  regionHints: RegionHints;
  evidence: EvidenceManifestItem[];
};

/** One direct upload: multipart POST of `file` plus `fields` to `url`. */
export type UploadTicket = {
  evidenceId: string;
  url: string;
  fields: Record<string, string>;
};

export type SubmissionResponse = {
  incidentId: string;
  status: ServerIncidentStatus;
  uploads: UploadTicket[];
};

export type StartAnalysisResponse = {
  status: ServerIncidentStatus;
  version: number;
};
