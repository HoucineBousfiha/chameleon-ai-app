// The incident report (PLAN.md Phases 8–9, Steps 4–5): what the server
// stores and the app shows. Shared by both sides, so no React Native imports.
//
// The report keeps four kinds of statements apart, and the app labels them:
// - observed: directly visible or audible in a piece of evidence;
// - user-provided: what the person said (description, voice note, answers);
// - interpretation: a possible explanation, never a finding;
// - unknown: listed under missing information and limitations.
// It never decides guilt, fault or causation, and holds no guidance (legal
// steps, authorities, procedures): that is a separate, later step.

import { isAppLanguage, type AppLanguage } from "@/i18n/languages";
import {
  EVIDENCE_KINDS,
  INCIDENT_TYPES,
  isDated,
  isEvidenceOrigin,
  type EvidenceKind,
  type EvidenceOrigin,
  type IncidentType,
} from "@/lib/incidents/model";
import { REGION_SOURCES, type RegionSource } from "@/lib/region/resolve";

export const REPORT_SCHEMA_VERSION = 1;

// --- region ----------------------------------------------------------------

/**
 * How sure we are of the incident's country, frozen when the incident is
 * first submitted (a later move or profile change never rewrites it):
 * - resolved: from where the phone was (last GPS country, network time zone);
 * - uncertain: only from the connection (VPN) or the phone's region setting;
 * - unknown: no usable signal. No country is assumed.
 */
export const REGION_STATUSES = ["resolved", "uncertain", "unknown"] as const;
export type RegionStatus = (typeof REGION_STATUSES)[number];

export type IncidentRegion = {
  country: string | null;
  source: RegionSource | null;
  status: RegionStatus;
};

// --- processing ------------------------------------------------------------

/** Server-side state of an incident's analysis. */
export const SERVER_INCIDENT_STATUSES = [
  "uploading",
  "queued",
  "processing",
  "ready",
  "failed",
  "deleting",
] as const;
export type ServerIncidentStatus = (typeof SERVER_INCIDENT_STATUSES)[number];

/**
 * Why an analysis stopped. Never a message from a provider.
 * not_an_incident: the screening found nothing that shows an incident
 * (every file unrelated or empty), so the full analysis never ran.
 */
export const ANALYSIS_FAILURES = [
  "evidence_unavailable",
  "not_an_incident",
  "ai_unavailable",
  "invalid_output",
  "queue_unavailable",
  "stalled",
  "unknown",
] as const;
export type AnalysisFailure = (typeof ANALYSIS_FAILURES)[number];

// --- report content --------------------------------------------------------

export const MODALITIES = [
  "visual",
  "audio",
  "transcript",
  "metadata",
] as const;
export type Modality = (typeof MODALITIES)[number];

export const CONFIDENCES = ["high", "medium", "low"] as const;
export type Confidence = (typeof CONFIDENCES)[number];

export const EVIDENCE_QUALITIES = [
  "good",
  "limited",
  "poor",
  "insufficient",
] as const;
export type EvidenceQuality = (typeof EVIDENCE_QUALITIES)[number];

/**
 * Where an offset comes from. "word": the transcription model's word
 * timings (checked against the recording's length). "approximate": the
 * analysis model's estimate (checked too, but never exact).
 */
export const TIMINGS = ["word", "approximate"] as const;
export type Timing = (typeof TIMINGS)[number];

export type Quote = {
  /** As spoken, in the speaker's language. Never translated here. */
  original: string;
  /** BCP 47 code of the spoken language, if identified. */
  language: string | null;
  /** In the report language, when it differs from the spoken one. */
  translation: string | null;
};

export type Observation = {
  id: string;
  description: string;
  modality: Modality;
  /** observed: visible or audible. interpretation: inferred from it. */
  basis: "observed" | "interpretation";
  /** The evidence it comes from (null only for metadata without a file). */
  evidenceId: string | null;
  /** Offsets into the evidence, in seconds. Null when not established. */
  startSec: number | null;
  endSec: number | null;
  timing: Timing | null;
  /** Text readable in the frame (signs, plates, documents). */
  visibleText: string | null;
  quote: Quote | null;
  /** What makes it unreliable (blur, noise, distance…), if anything. */
  uncertainty: string | null;
  keyMoment: boolean;
};

export type TranscriptSegment = {
  startSec: number | null;
  endSec: number | null;
  /** Anonymous label ("spk_1"), never a name. */
  speaker: string | null;
  text: string;
  translation: string | null;
  /** Parts that couldn't be made out. */
  unclear: boolean;
};

export type Transcript = {
  evidenceId: string;
  /** transcription: the dedicated speech model. analysis: the main model. */
  source: "transcription" | "analysis";
  language: string | null;
  timing: Timing | null;
  segments: TranscriptSegment[];
};

/**
 * Why a piece of evidence couldn't be used. integrity_mismatch: the stored
 * file's SHA-256 differs from the one taken on the phone at capture, so it
 * isn't analysed. not_relevant / no_content: the screening found it clearly
 * unrelated to any incident, or with nothing to see or hear (black frames,
 * a covered lens, silence), so it was left out of the analysis.
 */
export const EVIDENCE_ISSUES = [
  "unsupported",
  "processing_failed",
  "integrity_mismatch",
  "not_relevant",
  "no_content",
] as const;
export type EvidenceIssue = (typeof EVIDENCE_ISSUES)[number];

export type EvidenceEntry = {
  evidenceId: string;
  kind: EvidenceKind;
  /** 1-based position among evidence of its kind ("Video 2"). */
  index: number;
  capturedAt: string;
  /** Absent in reports written before library imports: camera. */
  origin?: EvidenceOrigin;
  durationMs: number | null;
  hasAudio: boolean | null;
  analyzed: boolean;
  issue: EvidenceIssue | null;
};

/**
 * The clock time of a moment: a photo's time, or a recording's time plus
 * the offset (approximate). Null when it can't be known, including for a
 * library file that carried no date (its time is only when it was added).
 */
export function momentClock(
  o: Pick<Observation, "startSec">,
  e: Pick<EvidenceEntry, "kind" | "capturedAt" | "origin"> | undefined,
): { iso: string; approximate: boolean } | null {
  if (!e || !isDated(e.origin)) return null;
  if (e.kind === "photo") return { iso: e.capturedAt, approximate: false };
  if (o.startSec == null) return null;
  return {
    iso: new Date(Date.parse(e.capturedAt) + o.startSec * 1000).toISOString(),
    approximate: true,
  };
}

/** A capture time (device clock) or a finding, in reading order. */
export type TimelineEntry =
  | { kind: "capture"; evidenceId: string; at: string }
  | { kind: "observation"; observationId: string; at: string | null };

export type Interpretation = {
  statement: string;
  confidence: Confidence;
  observationIds: string[];
};

export type FollowUpQuestion = {
  id: string;
  question: string;
  /**
   * A few likely short answers to tap (yes / no, a time of day…); absent
   * or empty when the question needs the person's own words. Absent in
   * reports written before choices existed.
   */
  choices?: string[];
};

export type FollowUpAnswer = {
  questionId: string;
  question: string;
  answer: string;
  answeredAt: string;
};

export type ReportCategory = {
  value: IncidentType | "unknown";
  confidence: Confidence;
  /** What the person picked, kept as given. */
  userHint: IncidentType | null;
  reason: string | null;
};

export type ReportContent = {
  schemaVersion: typeof REPORT_SCHEMA_VERSION;
  /** Analysis version this report comes from (1, 2… after updates). */
  version: number;
  language: AppLanguage;
  region: IncidentRegion;
  generatedAt: string;
  /** partial: some evidence couldn't be analysed (see evidence[].issue). */
  completeness: "complete" | "partial";
  evidenceQuality: EvidenceQuality;
  summary: string;
  category: ReportCategory;
  observations: Observation[];
  timeline: TimelineEntry[];
  transcripts: Transcript[];
  evidence: EvidenceEntry[];
  userProvided: {
    description: string | null;
    typeHint: IncidentType | null;
    /** The model's restatement of the person's account, in the report language. */
    accountSummary: string | null;
    /** Where the account and the evidence disagree. */
    conflicts: string[];
    /** Answers to the previous report's follow-up questions. */
    answers: FollowUpAnswer[];
  };
  interpretations: Interpretation[];
  missingInformation: string[];
  limitations: string[];
  followUpQuestions: FollowUpQuestion[];
};

// --- API -------------------------------------------------------------------

/** GET /api/incidents/:id */
export type IncidentAnalysisView = {
  incidentId: string;
  status: ServerIncidentStatus;
  /** Queued or processing for too long: the person may start it again. */
  stalled: boolean;
  failure: AnalysisFailure | null;
  /** Analysis version in progress or last finished. */
  version: number;
  language: AppLanguage;
  region: IncidentRegion;
  /** Latest finished report; kept while an update is processing. */
  report: ReportContent | null;
  /** The person's answers to `report`'s follow-up questions. */
  answers: FollowUpAnswer[];
};

// --- guards (the app never trusts a stored or fetched shape) ---------------

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
const isString = (v: unknown): v is string => typeof v === "string";
const isStringOrNull = (v: unknown) => v === null || isString(v);
const isNumberOrNull = (v: unknown) =>
  v === null || (typeof v === "number" && Number.isFinite(v));
const oneOf =
  <T extends string>(values: readonly T[]) =>
  (v: unknown): v is T =>
    values.includes(v as T);
const arrayOf = (v: unknown, item: (x: unknown) => boolean) =>
  Array.isArray(v) && v.every(item);

export const isRegionStatus = oneOf(REGION_STATUSES);
export const isServerIncidentStatus = oneOf(SERVER_INCIDENT_STATUSES);
export const isAnalysisFailure = oneOf(ANALYSIS_FAILURES);

export function isIncidentRegion(v: unknown): v is IncidentRegion {
  return (
    isObject(v) &&
    isStringOrNull(v.country) &&
    (v.source === null || oneOf(REGION_SOURCES)(v.source)) &&
    isRegionStatus(v.status)
  );
}

function isObservation(v: unknown): v is Observation {
  return (
    isObject(v) &&
    isString(v.id) &&
    isString(v.description) &&
    oneOf(MODALITIES)(v.modality) &&
    (v.basis === "observed" || v.basis === "interpretation") &&
    isStringOrNull(v.evidenceId) &&
    isNumberOrNull(v.startSec) &&
    isNumberOrNull(v.endSec) &&
    (v.timing === null || oneOf(TIMINGS)(v.timing)) &&
    isStringOrNull(v.visibleText) &&
    (v.quote === null ||
      (isObject(v.quote) &&
        isString(v.quote.original) &&
        isStringOrNull(v.quote.language) &&
        isStringOrNull(v.quote.translation))) &&
    isStringOrNull(v.uncertainty) &&
    typeof v.keyMoment === "boolean"
  );
}

function isTranscript(v: unknown): v is Transcript {
  return (
    isObject(v) &&
    isString(v.evidenceId) &&
    (v.source === "transcription" || v.source === "analysis") &&
    isStringOrNull(v.language) &&
    (v.timing === null || oneOf(TIMINGS)(v.timing)) &&
    arrayOf(
      v.segments,
      (s) =>
        isObject(s) &&
        isNumberOrNull(s.startSec) &&
        isNumberOrNull(s.endSec) &&
        isStringOrNull(s.speaker) &&
        isString(s.text) &&
        isStringOrNull(s.translation) &&
        typeof s.unclear === "boolean",
    )
  );
}

function isEvidenceEntry(v: unknown): v is EvidenceEntry {
  return (
    isObject(v) &&
    isString(v.evidenceId) &&
    oneOf(EVIDENCE_KINDS)(v.kind) &&
    typeof v.index === "number" &&
    isString(v.capturedAt) &&
    (v.origin === undefined || isEvidenceOrigin(v.origin)) &&
    isNumberOrNull(v.durationMs) &&
    (v.hasAudio === null || typeof v.hasAudio === "boolean") &&
    typeof v.analyzed === "boolean" &&
    (v.issue === null || oneOf(EVIDENCE_ISSUES)(v.issue))
  );
}

function isTimelineEntry(v: unknown): v is TimelineEntry {
  if (!isObject(v)) return false;
  if (v.kind === "capture") return isString(v.evidenceId) && isString(v.at);
  return (
    v.kind === "observation" &&
    isString(v.observationId) &&
    isStringOrNull(v.at)
  );
}

export function isFollowUpAnswer(v: unknown): v is FollowUpAnswer {
  return (
    isObject(v) &&
    isString(v.questionId) &&
    isString(v.question) &&
    isString(v.answer) &&
    isString(v.answeredAt)
  );
}

/** True when `v` is a report this version of the app can show. */
export function isReportContent(v: unknown): v is ReportContent {
  if (!isObject(v) || v.schemaVersion !== REPORT_SCHEMA_VERSION) return false;
  const category = v.category;
  const user = v.userProvided;
  return (
    typeof v.version === "number" &&
    isAppLanguage(v.language) &&
    isIncidentRegion(v.region) &&
    isString(v.generatedAt) &&
    (v.completeness === "complete" || v.completeness === "partial") &&
    oneOf(EVIDENCE_QUALITIES)(v.evidenceQuality) &&
    isString(v.summary) &&
    isObject(category) &&
    (category.value === "unknown" || oneOf(INCIDENT_TYPES)(category.value)) &&
    oneOf(CONFIDENCES)(category.confidence) &&
    (category.userHint === null || oneOf(INCIDENT_TYPES)(category.userHint)) &&
    isStringOrNull(category.reason) &&
    arrayOf(v.observations, isObservation) &&
    arrayOf(v.timeline, isTimelineEntry) &&
    arrayOf(v.transcripts, isTranscript) &&
    arrayOf(v.evidence, isEvidenceEntry) &&
    isObject(user) &&
    isStringOrNull(user.description) &&
    (user.typeHint === null || oneOf(INCIDENT_TYPES)(user.typeHint)) &&
    isStringOrNull(user.accountSummary) &&
    arrayOf(user.conflicts, isString) &&
    arrayOf(user.answers, isFollowUpAnswer) &&
    arrayOf(
      v.interpretations,
      (i) =>
        isObject(i) &&
        isString(i.statement) &&
        oneOf(CONFIDENCES)(i.confidence) &&
        arrayOf(i.observationIds, isString),
    ) &&
    arrayOf(v.missingInformation, isString) &&
    arrayOf(v.limitations, isString) &&
    arrayOf(
      v.followUpQuestions,
      (q) =>
        isObject(q) &&
        isString(q.id) &&
        isString(q.question) &&
        (q.choices === undefined || arrayOf(q.choices, isString)),
    )
  );
}

/** Parses GET /api/incidents/:id; null if the shape is wrong. */
export function parseAnalysisView(v: unknown): IncidentAnalysisView | null {
  if (!isObject(v)) return null;
  if (
    !isString(v.incidentId) ||
    !isServerIncidentStatus(v.status) ||
    typeof v.stalled !== "boolean" ||
    !(v.failure === null || isAnalysisFailure(v.failure)) ||
    typeof v.version !== "number" ||
    !isAppLanguage(v.language) ||
    !isIncidentRegion(v.region) ||
    !(v.report === null || isReportContent(v.report)) ||
    !arrayOf(v.answers, isFollowUpAnswer)
  ) {
    return null;
  }
  return v as IncidentAnalysisView;
}
