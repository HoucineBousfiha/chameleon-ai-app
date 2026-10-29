// Sending an incident for analysis: the request and response shapes shared by
// the app (src/lib/incidents/analysis.ts) and the API routes. No React Native
// imports here.
//
// 1. POST /api/incidents/analysis: the incident's metadata and evidence list.
//    The server records them and answers with one signed upload per file it
//    doesn't have yet.
// 2. Each file goes straight from the phone to ImageKit (private, in the
//    person's own folder); media never passes through our API.
// 3. POST /api/incidents/:id/uploads: the server checks the stored file
//    (path, privacy, size) against what the phone said.
// 4. POST /api/incidents/:id/analyze: queues the analysis.
//
// Coordinates never leave the phone: only the city name and country codes.

import type { AppLanguage } from "@/i18n/languages";
import type { EvidenceKind, IncidentType } from "@/lib/incidents/model";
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
  /** SHA-256 taken on the phone at capture (hex). */
  sha256: string;
  capturedAt: string;
};

export type SubmissionRequest = {
  incidentId: string;
  type: IncidentType | null;
  description: string | null;
  occurredAt: string;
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
