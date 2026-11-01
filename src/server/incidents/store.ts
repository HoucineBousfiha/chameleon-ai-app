import type { AppLanguage } from "@/i18n/languages";
import type {
  EvidenceKind,
  EvidenceOrigin,
  IncidentType,
  OccurredAtSource,
} from "@/lib/incidents/model";
import type {
  AnalysisFailure,
  FollowUpAnswer,
  IncidentRegion,
  ReportContent,
  ServerIncidentStatus,
} from "@/lib/reports/model";
import type { CustodyEntry } from "@/lib/custody/model";
import type { KeyBackup } from "@/lib/vault/keyring";
import type { AnalysisOutput } from "@/server/analysis/validate";

// What the incident service and the analysis pipeline need from storage.
// drizzle-store.ts implements it on Neon; tests use an in-memory one. Dates
// are ISO strings so values survive Inngest step serialisation.

export type StoredIncident = {
  id: string;
  userId: string;
  type: IncidentType | null;
  description: string | null;
  occurredAt: string;
  occurredAtSource: OccurredAtSource;
  city: string | null;
  language: AppLanguage;
  region: IncidentRegion;
  status: ServerIncidentStatus;
  analysisVersion: number;
  failure: AnalysisFailure | null;
  statusChangedAt: string;
};

export type GeminiFileRef = {
  name: string;
  uri: string;
  mimeType: string;
  expiresAt: string | null;
};

export type StoredEvidence = {
  id: string;
  incidentId: string;
  kind: EvidenceKind;
  mime: string;
  sizeBytes: number;
  durationMs: number | null;
  width: number | null;
  height: number | null;
  hasAudio: boolean | null;
  sha256Client: string;
  capturedAt: string;
  origin: EvidenceOrigin;
  /** Null only for files uploaded before encryption existed. */
  encryption: "chev1" | null;
  keyId: string | null;
  wrappedKey: string | null;
  cipherSha256: string | null;
  cipherSize: number | null;
  uploadStatus: "pending" | "verified";
  imagekitFileId: string | null;
  imagekitPath: string | null;
  gemini: GeminiFileRef | null;
};

export type NewEvidence = Omit<
  StoredEvidence,
  "uploadStatus" | "imagekitFileId" | "imagekitPath" | "gemini"
>;

export type StoredReport = {
  version: number;
  content: ReportContent;
  answers: FollowUpAnswer[];
};

export type AnalysisPatch = {
  status?: "queued" | "processing" | "completed" | "failed";
  model?: string;
  transcribeModel?: string | null;
  output?: AnalysisOutput;
  failure?: AnalysisFailure | null;
  inputTokens?: number;
  outputTokens?: number;
  startedAt?: string;
  completedAt?: string;
};

export type StoredPushToken = {
  token: string;
  userId: string;
  platform: "ios" | "android";
  language: AppLanguage;
};

export interface IncidentStore {
  getIncident(id: string): Promise<StoredIncident | null>;
  /** A person's incidents (not being deleted), newest first. */
  listIncidents(userId: string): Promise<StoredIncident[]>;
  /** Inserts unless the id exists; returns the stored row either way. */
  createIncident(
    incident: Omit<
      StoredIncident,
      "statusChangedAt" | "analysisVersion" | "failure"
    >,
  ): Promise<StoredIncident>;
  /** The person's own fields and the report language. Never the region. */
  updateIncidentDetails(
    id: string,
    details: Pick<
      StoredIncident,
      | "type"
      | "description"
      | "occurredAt"
      | "occurredAtSource"
      | "city"
      | "language"
    >,
  ): Promise<void>;

  listEvidence(incidentId: string): Promise<StoredEvidence[]>;
  /** Inserts what's new; existing ids are left as they are. */
  addEvidence(items: NewEvidence[]): Promise<void>;
  removeEvidence(ids: string[]): Promise<void>;
  markEvidenceVerified(id: string, fileId: string, path: string): Promise<void>;
  cacheGeminiFile(id: string, file: GeminiFileRef): Promise<void>;

  /**
   * Starts analysis version n+1 unless one is queued or processing since
   * after `staleBefore`. Atomic: two requests at once start one. Returns the
   * new version, or null if one is already running.
   */
  beginAnalysis(
    incidentId: string,
    staleBefore: string,
    now: string,
  ): Promise<number | null>;
  /** Only applies while `version` is the incident's latest. */
  setStatus(
    incidentId: string,
    version: number,
    status: ServerIncidentStatus,
    failure: AnalysisFailure | null,
    now: string,
  ): Promise<void>;
  getAnalysisStatus(
    incidentId: string,
    version: number,
  ): Promise<AnalysisPatch["status"] | null>;
  updateAnalysis(
    incidentId: string,
    version: number,
    patch: AnalysisPatch,
  ): Promise<void>;

  /** Inserts the report for a version; false if it already existed. */
  saveReport(
    incidentId: string,
    version: number,
    language: AppLanguage,
    content: ReportContent,
  ): Promise<boolean>;
  latestReport(incidentId: string): Promise<StoredReport | null>;
  saveAnswers(
    incidentId: string,
    version: number,
    answers: FollowUpAnswer[],
  ): Promise<void>;

  markDeleting(incidentId: string, now: string): Promise<void>;
  /** Gemini files of one incident, or of all a person's incidents. */
  geminiFiles(
    scope: { incidentId: string } | { userId: string },
  ): Promise<string[]>;
  /** Deletes rows (evidence, analyses, reports cascade). */
  deleteIncidents(
    scope: { incidentId: string } | { userId: string },
  ): Promise<number>;

  /** Stores sealed data keys for one run (replacing any for that run). */
  saveKeyGrants(
    grants: {
      incidentId: string;
      version: number;
      evidenceId: string;
      sealedKey: string;
      expiresAt: string;
    }[],
  ): Promise<void>;
  getKeyGrant(
    incidentId: string,
    version: number,
    evidenceId: string,
    now: string,
  ): Promise<string | null>;
  /** One run's grants, an incident's, or every expired one. */
  deleteKeyGrants(
    scope:
      | { incidentId: string; version?: number }
      | { expiredBefore: string },
  ): Promise<number>;
  /** Forgets Gemini copies once deleted there. */
  clearGeminiFiles(evidenceIds: string[]): Promise<void>;

  /** The incident's last server custody entry (to chain the next one). */
  lastCustody(incidentId: string): Promise<{ seq: number; hash: string } | null>;
  /** Inserts an entry; false if its seq was taken meanwhile. */
  insertCustody(entry: CustodyEntry): Promise<boolean>;
  listCustody(incidentId: string): Promise<CustodyEntry[]>;

  /** Saves a device token for this person (moving it if it was someone else's). */
  savePushToken(token: StoredPushToken): Promise<void>;
  /** Removes a token; with `userId`, only if it's theirs. */
  deletePushToken(token: string, userId?: string): Promise<void>;
  deletePushTokens(tokens: string[]): Promise<void>;
  listPushTokens(userId: string): Promise<StoredPushToken[]>;
  markPushSent(tokens: string[], at: string): Promise<void>;

  getKeyBackup(userId: string): Promise<KeyBackup | null>;
  saveKeyBackup(userId: string, backup: KeyBackup): Promise<void>;
  deleteKeyBackup(userId: string): Promise<void>;

  /** Reports this person emailed since `sinceIso` (daily limit). */
  countReportEmails(userId: string, sinceIso: string): Promise<number>;
  recordReportEmail(row: {
    id: string;
    userId: string;
    incidentId: string;
    reportVersion: number;
    toSelf: boolean;
    recipientDomain: string;
    providerId: string | null;
    createdAt: string;
  }): Promise<void>;
}
