import {
  INCIDENT_TYPES,
  type EvidenceKind,
  type EvidenceOrigin,
  type IncidentType,
} from "@/lib/incidents/model";
import {
  CONFIDENCES,
  EVIDENCE_QUALITIES,
  MODALITIES,
  type Confidence,
  type EvidenceQuality,
  type FollowUpQuestion,
  type Interpretation,
  type Modality,
  type Observation,
  type Quote,
  type Timing,
  type Transcript,
  type TranscriptSegment,
} from "@/lib/reports/model";

// Every model answer goes through here before it is stored or shown. The
// model's JSON schema is a request, not a guarantee: anything that doesn't
// fit is dropped or set to its "not established" value, never filled in.
// - Evidence labels must name evidence of this incident, of a kind that can
//   carry the observation (no "visual" finding from a voice note).
// - Offsets must fall inside the recording; otherwise they're removed.
//   Photos have none. Model offsets are always marked approximate.
// - Free text is trimmed and capped; lists are capped.
// Only an answer with no usable summary is rejected outright (retried).

/** The evidence as the model sees it, labelled E1, E2… */
export type AnalysisEvidence = {
  id: string;
  label: string;
  kind: EvidenceKind;
  mime: string;
  durationMs: number | null;
  hasAudio: boolean | null;
  capturedAt: string;
  origin: EvidenceOrigin;
};

export type AnalysisOutput = {
  summary: string;
  category: {
    value: IncidentType | "unknown";
    confidence: Confidence;
    reason: string | null;
  };
  evidenceQuality: EvidenceQuality;
  observations: Observation[];
  /** Speech found by the analysis model (videos, or the voice note fallback). */
  transcripts: Transcript[];
  accountSummary: string | null;
  conflicts: string[];
  /** Report-language translations of the voice-note transcript, by segment. */
  voiceNoteTranslations: { segment: number; translation: string }[];
  interpretations: Interpretation[];
  missingInformation: string[];
  limitations: string[];
  followUpQuestions: FollowUpQuestion[];
};

export class InvalidAnalysisOutput extends Error {
  constructor(reason: string) {
    super(`Invalid analysis output: ${reason}`);
    this.name = "InvalidAnalysisOutput";
  }
}

const MAX_OBSERVATIONS = 40;
const MAX_LIST = 12;
const MAX_SEGMENTS = 200;
const MAX_QUESTIONS = 3;
const MAX_CHOICES = 4;
const CHOICE_MAX_LENGTH = 60;
const TEXT_MAX = 800;
const SUMMARY_MAX = 2000;
/** Slack for rounding at the end of a recording. */
const END_SLACK_S = 0.5;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function text(value: unknown, max = TEXT_MAX): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : null;
}

function texts(value: unknown, max = MAX_LIST): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of value) {
    const t = text(item);
    if (t && !seen.has(t)) {
      seen.add(t);
      out.push(t);
    }
    if (out.length >= max) break;
  }
  return out;
}

const pick = <T extends string>(
  values: readonly T[],
  value: unknown,
  fallback: T,
): T => (values.includes(value as T) ? (value as T) : fallback);

function seconds(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.round(value * 10) / 10
    : null;
}

/** Offsets that fit the evidence, or nulls. */
export function checkOffsets(
  evidence: AnalysisEvidence | null,
  start: unknown,
  end: unknown,
  timing: Timing = "approximate",
): { startSec: number | null; endSec: number | null; timing: Timing | null } {
  const none = { startSec: null, endSec: null, timing: null };
  if (!evidence || evidence.kind === "photo") return none;
  let s = seconds(start);
  let e = seconds(end);
  const limit =
    evidence.durationMs != null
      ? evidence.durationMs / 1000 + END_SLACK_S
      : Infinity;
  if (s != null && s > limit) return none;
  if (e != null && (e > limit || (s != null && e < s))) e = null;
  if (s == null) e = null;
  return { startSec: s, endSec: e, timing: s == null ? null : timing };
}

/** Can this kind of evidence carry this kind of observation? */
function fits(modality: Modality, evidence: AnalysisEvidence | null) {
  if (modality === "metadata") return true;
  if (!evidence) return false;
  switch (modality) {
    case "visual":
      return evidence.kind === "video" || evidence.kind === "photo";
    case "audio":
      return (
        evidence.kind === "voice" ||
        (evidence.kind === "video" && evidence.hasAudio !== false)
      );
    case "transcript":
      return (
        evidence.kind === "voice" ||
        (evidence.kind === "video" && evidence.hasAudio !== false)
      );
  }
}

function quote(value: unknown): Quote | null {
  if (!isObject(value)) return null;
  const original = text(value.original);
  if (!original) return null;
  const translation = text(value.translation);
  return {
    original,
    language: text(value.language, 20),
    // A "translation" identical to the original adds nothing.
    translation: translation && translation !== original ? translation : null,
  };
}

/** Parses the model's text as JSON (tolerates a ```json fence). */
export function parseModelJson(raw: string): unknown {
  const body = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "");
  try {
    return JSON.parse(body);
  } catch {
    throw new InvalidAnalysisOutput("not JSON");
  }
}

export function validateAnalysis(
  raw: unknown,
  evidence: AnalysisEvidence[],
  options: { voiceTranscriptSegments: number } = { voiceTranscriptSegments: 0 },
): AnalysisOutput {
  if (!isObject(raw)) throw new InvalidAnalysisOutput("not an object");
  const summary = text(raw.summary, SUMMARY_MAX);
  if (!summary) throw new InvalidAnalysisOutput("no summary");

  const byLabel = new Map(evidence.map((e) => [e.label.toUpperCase(), e]));
  const evidenceFor = (ref: unknown) =>
    typeof ref === "string"
      ? (byLabel.get(ref.trim().toUpperCase()) ?? null)
      : null;

  // Observations get our own ids (O1, O2…); the model's ids are mapped so
  // interpretations can still point at them.
  const idMap = new Map<string, string>();
  const observations: Observation[] = [];
  for (const item of Array.isArray(raw.observations) ? raw.observations : []) {
    if (observations.length >= MAX_OBSERVATIONS) break;
    if (!isObject(item)) continue;
    const description = text(item.description);
    if (!description) continue;
    if (!MODALITIES.includes(item.modality as Modality)) continue;
    const modality = item.modality as Modality;
    const source = evidenceFor(item.evidenceRef);
    if (!fits(modality, source)) continue;

    const id = `O${observations.length + 1}`;
    if (typeof item.id === "string" && !idMap.has(item.id)) {
      idMap.set(item.id, id);
    }
    observations.push({
      id,
      description,
      modality,
      // Only what the model explicitly marks as observed counts as observed.
      basis:
        item.basis === "observed" || item.basis === "interpretation"
          ? item.basis
          : "interpretation",
      evidenceId: source?.id ?? null,
      // The model's own estimate, even over a voice note: never exact.
      ...checkOffsets(source, item.startSec, item.endSec),
      visibleText: modality === "visual" ? text(item.visibleText) : null,
      quote:
        modality === "audio" || modality === "transcript"
          ? quote(item.quote)
          : null,
      uncertainty: text(item.uncertainty),
      keyMoment: item.keyMoment === true,
    });
  }

  const transcripts: Transcript[] = [];
  for (const item of Array.isArray(raw.transcripts) ? raw.transcripts : []) {
    if (!isObject(item)) continue;
    const source = evidenceFor(item.evidenceRef);
    if (!source || !fits("transcript", source)) continue;
    if (transcripts.some((t) => t.evidenceId === source.id)) continue;
    const segments: TranscriptSegment[] = [];
    for (const s of Array.isArray(item.segments) ? item.segments : []) {
      if (segments.length >= MAX_SEGMENTS) break;
      if (!isObject(s)) continue;
      const segmentText = text(s.text);
      if (!segmentText) continue;
      const offsets = checkOffsets(source, s.startSec, s.endSec);
      const translation = text(s.translation);
      segments.push({
        startSec: offsets.startSec,
        endSec: offsets.endSec,
        speaker: text(s.speaker, 20),
        text: segmentText,
        translation:
          translation && translation !== segmentText ? translation : null,
        unclear: s.unclear === true,
      });
    }
    if (segments.length === 0) continue;
    transcripts.push({
      evidenceId: source.id,
      source: "analysis",
      language: text(item.language, 20),
      timing: segments.some((s) => s.startSec != null) ? "approximate" : null,
      segments,
    });
  }

  const interpretations: Interpretation[] = [];
  for (const item of Array.isArray(raw.interpretations)
    ? raw.interpretations
    : []) {
    if (interpretations.length >= MAX_LIST) break;
    if (!isObject(item)) continue;
    const statement = text(item.statement);
    if (!statement) continue;
    const ids = Array.isArray(item.observationIds) ? item.observationIds : [];
    interpretations.push({
      statement,
      confidence: pick(CONFIDENCES, item.confidence, "low"),
      observationIds: [
        ...new Set(
          ids
            .map((v: unknown) =>
              typeof v === "string" ? idMap.get(v) : undefined,
            )
            .filter((v): v is string => v !== undefined),
        ),
      ],
    });
  }

  const followUpQuestions: FollowUpQuestion[] = [];
  const asked = new Set<string>();
  for (const q of Array.isArray(raw.followUpQuestions) ? raw.followUpQuestions : []) {
    if (followUpQuestions.length >= MAX_QUESTIONS) break;
    const question = text(isObject(q) ? q.question : q);
    if (!question || asked.has(question)) continue;
    asked.add(question);
    // Short taps, or none: one lone choice isn't a choice.
    const choices = texts(isObject(q) ? q.choices : null, MAX_CHOICES).filter(
      (c) => c.length <= CHOICE_MAX_LENGTH,
    );
    followUpQuestions.push({
      id: `Q${followUpQuestions.length + 1}`,
      question,
      choices: choices.length >= 2 ? choices : [],
    });
  }

  const category = isObject(raw.category) ? raw.category : {};
  const account = isObject(raw.userAccount) ? raw.userAccount : {};

  const voiceNoteTranslations: AnalysisOutput["voiceNoteTranslations"] = [];
  for (const item of Array.isArray(account.voiceNoteTranslations)
    ? account.voiceNoteTranslations
    : []) {
    if (!isObject(item)) continue;
    const segment = item.segment;
    const translation = text(item.translation);
    if (
      typeof segment === "number" &&
      Number.isInteger(segment) &&
      segment >= 1 &&
      segment <= options.voiceTranscriptSegments &&
      translation &&
      !voiceNoteTranslations.some((t) => t.segment === segment)
    ) {
      voiceNoteTranslations.push({ segment, translation });
    }
  }

  return {
    summary,
    category: {
      value:
        category.value === "unknown"
          ? "unknown"
          : pick(
              [...INCIDENT_TYPES, "unknown"] as const,
              category.value,
              "unknown",
            ),
      confidence: pick(CONFIDENCES, category.confidence, "low"),
      reason: text(category.reason),
    },
    evidenceQuality: pick(EVIDENCE_QUALITIES, raw.evidenceQuality, "limited"),
    observations,
    transcripts,
    accountSummary: text(account.summary, SUMMARY_MAX),
    conflicts: texts(account.conflicts),
    voiceNoteTranslations,
    interpretations,
    missingInformation: texts(raw.missingInformation),
    limitations: texts(raw.limitations),
    followUpQuestions,
  };
}
