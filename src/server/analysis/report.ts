import type { AppLanguage } from "@/i18n/languages";
import type { EvidenceKind, IncidentType } from "@/lib/incidents/model";
import {
  REPORT_SCHEMA_VERSION,
  type EvidenceEntry,
  type EvidenceIssue,
  type FollowUpAnswer,
  type IncidentRegion,
  type ReportContent,
  type TimelineEntry,
  type Transcript,
} from "@/lib/reports/model";
import type {
  AnalysisEvidence,
  AnalysisOutput,
} from "@/server/analysis/validate";

// Step 5: the report, built from the validated analysis without another
// model call. Everything here is deterministic: evidence numbering, the
// timeline (capture times from the phone's metadata, plus findings placed
// at their offset), transcripts with their translations, and whether the
// report is partial. Labels and dates are rendered by the app in the
// person's language; the only free text comes from the analysis, already
// written in the report language.

export type ReportInput = {
  version: number;
  language: AppLanguage;
  region: IncidentRegion;
  typeHint: IncidentType | null;
  description: string | null;
  answers: FollowUpAnswer[];
  /** Every piece of evidence the incident has, analysed or not. */
  evidence: AnalysisEvidence[];
  issues: Record<string, EvidenceIssue>;
  analysis: AnalysisOutput;
  voiceTranscript: Transcript | null;
  now: Date;
};

const KIND_ORDER: EvidenceKind[] = ["video", "photo", "voice"];

function evidenceEntries(
  evidence: AnalysisEvidence[],
  issues: Record<string, EvidenceIssue>,
): EvidenceEntry[] {
  const counters: Record<EvidenceKind, number> = {
    video: 0,
    photo: 0,
    voice: 0,
  };
  return [...evidence]
    .sort(
      (a, b) =>
        KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) ||
        a.capturedAt.localeCompare(b.capturedAt),
    )
    .map((e) => ({
      evidenceId: e.id,
      kind: e.kind,
      index: ++counters[e.kind],
      capturedAt: e.capturedAt,
      durationMs: e.durationMs,
      hasAudio: e.hasAudio,
      analyzed: !issues[e.id],
      issue: issues[e.id] ?? null,
    }));
}

function buildTimeline(
  evidence: AnalysisEvidence[],
  analysis: AnalysisOutput,
): TimelineEntry[] {
  const byId = new Map(evidence.map((e) => [e.id, e]));
  type Keyed = { entry: TimelineEntry; key: number; order: number };
  const keyed: Keyed[] = [];

  evidence.forEach((e, i) => {
    keyed.push({
      entry: { kind: "capture", evidenceId: e.id, at: e.capturedAt },
      key: Date.parse(e.capturedAt),
      order: i,
    });
  });

  analysis.observations.forEach((o, i) => {
    const source = o.evidenceId ? byId.get(o.evidenceId) : undefined;
    // Clock time = capture time + offset. Both come from the phone or the
    // checked offsets; the app shows offsets as approximate.
    let at: string | null = null;
    if (source) {
      const base = Date.parse(source.capturedAt);
      if (source.kind === "photo") at = source.capturedAt;
      else if (o.startSec != null)
        at = new Date(base + o.startSec * 1000).toISOString();
    }
    keyed.push({
      entry: { kind: "observation", observationId: o.id, at },
      // Undated findings follow their evidence's capture; findings without
      // evidence go last.
      key: at
        ? Date.parse(at)
        : source
          ? Date.parse(source.capturedAt)
          : Number.MAX_SAFE_INTEGER,
      order: evidence.length + i,
    });
  });

  return keyed
    .sort((a, b) => a.key - b.key || a.order - b.order)
    .map((k) => k.entry);
}

function transcripts(input: ReportInput): Transcript[] {
  const out: Transcript[] = [];
  const voice = input.voiceTranscript;
  if (voice) {
    const translations = new Map(
      input.analysis.voiceNoteTranslations.map((t) => [
        t.segment,
        t.translation,
      ]),
    );
    out.push({
      ...voice,
      segments: voice.segments.map((s, i) => ({
        ...s,
        translation: translations.get(i + 1) ?? s.translation,
      })),
    });
  }
  for (const t of input.analysis.transcripts) {
    // The dedicated transcription wins over the analysis model's reading.
    if (voice && t.evidenceId === voice.evidenceId) continue;
    out.push(t);
  }
  return out;
}

export function buildReport(input: ReportInput): ReportContent {
  const { analysis } = input;
  const evidence = evidenceEntries(input.evidence, input.issues);
  return {
    schemaVersion: REPORT_SCHEMA_VERSION,
    version: input.version,
    language: input.language,
    region: input.region,
    generatedAt: input.now.toISOString(),
    completeness: evidence.some((e) => !e.analyzed) ? "partial" : "complete",
    evidenceQuality: analysis.evidenceQuality,
    summary: analysis.summary,
    category: {
      value: analysis.category.value,
      confidence: analysis.category.confidence,
      userHint: input.typeHint,
      reason: analysis.category.reason,
    },
    observations: analysis.observations,
    timeline: buildTimeline(input.evidence, analysis),
    transcripts: transcripts(input),
    evidence,
    userProvided: {
      description: input.description,
      typeHint: input.typeHint,
      accountSummary: analysis.accountSummary,
      conflicts: analysis.conflicts,
      answers: input.answers,
    },
    interpretations: analysis.interpretations,
    missingInformation: analysis.missingInformation,
    limitations: analysis.limitations,
    followUpQuestions: analysis.followUpQuestions,
  };
}
