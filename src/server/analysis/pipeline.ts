import type {
  AnalysisFailure,
  EvidenceIssue,
  Transcript,
} from "@/lib/reports/model";
import { buildContents, systemInstruction } from "@/server/analysis/prompt";
import { buildReport } from "@/server/analysis/report";
import {
  buildScreenContents,
  decideScreening,
  readScreening,
  screenInstruction,
  type Screening,
} from "@/server/analysis/screen";
import { parseTranscription } from "@/server/analysis/transcript";
import {
  parseModelJson,
  validateAnalysis,
  type AnalysisEvidence,
  type AnalysisOutput,
} from "@/server/analysis/validate";
import { geminiMimeType, type Part, type Usage } from "@/server/gemini";
import type {
  GeminiFileRef,
  IncidentStore,
  StoredEvidence,
} from "@/server/incidents/store";

// Steps 4 and 5, from a queued analysis to a stored report. Each stage is a
// step: Inngest retries it on failure and never re-runs one that finished,
// so a retried or duplicate run can't upload twice, analyse twice or store
// two reports (saveReport is also unique per incident and version).
//
// Evidence is stored encrypted. Preparing a file opens it with the data
// key the person released for this run (in memory, never stored), checks
// it against the capture fingerprint and gives it to Gemini. Whatever
// happens, the run ends by releasing everything: its keys and its Gemini
// copies are deleted.
//
//   load → prepare each file (decrypt → check → Gemini)
//        → screen every file (is it an incident at all? fast, one call)
//          alongside transcribing the voice note (gemini-3.5-transcribe)
//        → analyse what's left (gemini-3.8-flash, one multimodal call)
//        → validate → build and save the report → "ready" → release
//
// A file that can't be processed makes the report partial, not failed. The
// run fails (recoverably: the person can start it again) only when no
// evidence could be processed, the screening found nothing that shows an
// incident (not_an_incident: the full analysis never runs, nothing is
// charged) or the AI gave no usable answer. The original
// evidence and the person's own text are never modified.
// The workflow ends at the report: nothing here produces or queues guidance.

/** Inngest's step.run in production; a plain call in tests. */
export type StepRunner = <T>(id: string, fn: () => Promise<T>) => Promise<T>;

export type PipelineDeps = {
  store: IncidentStore;
  models: { analysis: string; transcribe: string; screen: string };
  /** Opens one stored file with this run's key and gives it to Gemini. */
  prepareFile(
    evidence: StoredEvidence,
    run: { incidentId: string; version: number },
  ): Promise<GeminiFileRef>;
  /** Deletes the run's keys and every Gemini copy of the incident's files. */
  release(run: { incidentId: string; version: number }): Promise<void>;
  transcribe(file: GeminiFileRef): Promise<{
    parts: Record<string, unknown>[];
    usage: Usage;
  }>;
  /** The fast relevance check (analysis/screen.ts). */
  screen(request: {
    systemInstruction: string;
    parts: Part[];
  }): Promise<{ text: string; finishReason: string | null; usage: Usage }>;
  analyze(request: {
    systemInstruction: string;
    parts: Part[];
  }): Promise<{ text: string; finishReason: string | null; usage: Usage }>;
  now(): Date;
};

export type PipelineEvent = {
  userId: string;
  incidentId: string;
  version: number;
};

export type PipelineResult =
  | { outcome: "ready"; completeness: "complete" | "partial" }
  | { outcome: "failed"; failure: AnalysisFailure }
  | {
      outcome: "skipped";
      reason: "not-found" | "superseded" | "already-finished";
    };

/** Errors cross Inngest's serialisation as plain objects: match by text. */
function errorText(error: unknown): string {
  if (error instanceof Error) {
    const cause = (error as { cause?: unknown }).cause;
    return `${error.name} ${error.message} ${cause instanceof Error ? cause.message : ""}`;
  }
  return String(error);
}

export function failureOf(error: unknown): AnalysisFailure {
  return /Invalid analysis output/.test(errorText(error))
    ? "invalid_output"
    : "ai_unavailable";
}

export function issueOf(error: unknown): EvidenceIssue {
  return /integrity/i.test(errorText(error))
    ? "integrity_mismatch"
    : "processing_failed";
}

/** Model finish reasons that mean the answer is cut short or withheld. */
const BAD_FINISH = new Set([
  "MAX_TOKENS",
  "SAFETY",
  "RECITATION",
  "BLOCKLIST",
  "PROHIBITED_CONTENT",
  "OTHER",
]);

export async function runAnalysisPipeline(
  event: PipelineEvent,
  run: StepRunner,
  deps: PipelineDeps,
): Promise<PipelineResult> {
  const { userId, incidentId, version } = event;
  const { store } = deps;

  const loaded = await run("load", async () => {
    const incident = await store.getIncident(incidentId);
    // Deleted, or (never expected) not this person's: nothing to do.
    if (
      !incident ||
      incident.userId !== userId ||
      incident.status === "deleting"
    ) {
      return { skip: "not-found" as const };
    }
    if (incident.analysisVersion !== version)
      return { skip: "superseded" as const };
    const status = await store.getAnalysisStatus(incidentId, version);
    if (status === "completed" || status === "failed") {
      return { skip: "already-finished" as const };
    }
    const now = deps.now().toISOString();
    await store.setStatus(incidentId, version, "processing", null, now);
    await store.updateAnalysis(incidentId, version, {
      status: "processing",
      model: deps.models.analysis,
      transcribeModel: deps.models.transcribe,
      startedAt: now,
    });
    const evidence = await store.listEvidence(incidentId);
    const previous = await store.latestReport(incidentId);
    return { incident, evidence, answers: previous?.answers ?? [] };
  });
  if (loaded.skip) return { outcome: "skipped", reason: loaded.skip };
  const { incident, evidence, answers } = loaded;

  const labelled: AnalysisEvidence[] = [...evidence]
    .sort((a, b) => a.capturedAt.localeCompare(b.capturedAt))
    .map((e, i) => ({
      id: e.id,
      label: `E${i + 1}`,
      kind: e.kind,
      mime: e.mime,
      durationMs: e.durationMs,
      hasAudio: e.hasAudio,
      capturedAt: e.capturedAt,
      origin: e.origin,
    }));

  const release = () =>
    run("release-evidence", () => deps.release({ incidentId, version }));

  const fail = async (failure: AnalysisFailure): Promise<PipelineResult> => {
    await release();
    await run("mark-failed", async () => {
      const now = deps.now().toISOString();
      await store.updateAnalysis(incidentId, version, {
        status: "failed",
        failure,
        completedAt: now,
      });
      await store.setStatus(incidentId, version, "failed", failure, now);
    });
    return { outcome: "failed", failure };
  };

  // Each file on its own: one failure doesn't stop the others.
  const files: Record<string, GeminiFileRef> = {};
  const issues: Record<string, EvidenceIssue> = {};
  for (const e of evidence) {
    if (e.uploadStatus !== "verified") {
      issues[e.id] = "processing_failed";
      continue;
    }
    if (!geminiMimeType(e.mime)) {
      issues[e.id] = "unsupported";
      continue;
    }
    try {
      files[e.id] = await run(`prepare-${e.id}`, () =>
        deps.prepareFile(e, { incidentId, version }),
      );
    } catch (error) {
      issues[e.id] = issueOf(error);
    }
  }
  if (Object.keys(files).length === 0) return fail("evidence_unavailable");

  const prepared = labelled.filter((e) => files[e.id]);
  const noUsage: Usage = { inputTokens: 0, outputTokens: 0 };

  // Is this an incident at all? Never fails the run: any error, a withheld
  // answer or an unreadable one keeps every file (fail open), and it isn't
  // retried, so a slow or broken check costs seconds, not minutes.
  const screenFiles = () =>
    run("screen-evidence", async () => {
      try {
        const response = await deps.screen({
          systemInstruction: screenInstruction(),
          parts: buildScreenContents({
            typeHint: incident.type,
            description: incident.description,
            evidence: prepared.map((e) => ({
              ...e,
              file: { uri: files[e.id].uri, mimeType: files[e.id].mimeType },
            })),
          }),
        });
        const screening: Screening =
          response.finishReason && BAD_FINISH.has(response.finishReason)
            ? { status: "skipped" }
            : readScreening(response.text, prepared);
        return { screening, usage: response.usage };
      } catch {
        return { screening: { status: "skipped" } as Screening, usage: noUsage };
      }
    });

  // The voice note gets the dedicated speech model (word timings). If that
  // fails, its audio goes to the main model instead, so it's never lost.
  const voice = evidence.find((e) => e.kind === "voice" && files[e.id]);
  const transcribeVoice = async (): Promise<{
    transcript: Transcript | null;
    usage: Usage;
  }> => {
    if (!voice) return { transcript: null, usage: noUsage };
    try {
      return await run("transcribe-voice-note", async () => {
        const { parts, usage } = await deps.transcribe(files[voice.id]);
        return {
          transcript: parseTranscription(voice.id, parts, voice.durationMs),
          usage,
        };
      });
    } catch {
      return { transcript: null, usage: noUsage };
    }
  };

  // Side by side: neither needs the other, so the check adds no wait to
  // an incident with a voice note.
  const [screened, transcribed] = await Promise.all([
    screenFiles(),
    transcribeVoice(),
  ]);
  const screenUsage = screened.usage;
  const decision = decideScreening(
    screened.screening,
    prepared.map((e) => e.id),
  );
  if (decision.rejected) return fail("not_an_incident");
  const excluded = decision.excluded;
  const transcribeUsage = transcribed.usage;
  const voiceTranscript =
    voice && !excluded[voice.id] ? transcribed.transcript : null;

  const usable = prepared.filter((e) => !excluded[e.id]);
  let analysis: { output: AnalysisOutput; usage: Usage };
  try {
    analysis = await run("analyze", async () => {
      const response = await deps.analyze({
        systemInstruction: systemInstruction(
          incident.language,
          incident.region,
        ),
        parts: buildContents({
          language: incident.language,
          region: incident.region,
          typeHint: incident.type,
          occurredAt: incident.occurredAt,
          occurredAtSource: incident.occurredAtSource,
          city: incident.city,
          description: incident.description,
          answers,
          evidence: usable.map((e) => ({
            ...e,
            file:
              e.kind === "voice" && voiceTranscript
                ? null
                : { uri: files[e.id].uri, mimeType: files[e.id].mimeType },
          })),
          unavailable: labelled.filter((e) => issues[e.id]).map((e) => e.label),
          excluded: labelled.filter((e) => excluded[e.id]).map((e) => e.label),
          voiceTranscript,
        }),
      });
      if (response.finishReason && BAD_FINISH.has(response.finishReason)) {
        throw new Error(
          `Invalid analysis output: finish ${response.finishReason}`,
        );
      }
      // Invalid output throws here, so Inngest asks the model again.
      const output = validateAnalysis(parseModelJson(response.text), usable, {
        voiceTranscriptSegments: voiceTranscript?.segments.length ?? 0,
      });
      return { output, usage: response.usage };
    });
  } catch (error) {
    return fail(failureOf(error));
  }

  const completeness = await run("save-report", async () => {
    const now = deps.now();
    const content = buildReport({
      version,
      language: incident.language,
      region: incident.region,
      typeHint: incident.type,
      description: incident.description,
      answers,
      evidence: labelled,
      issues: { ...issues, ...excluded },
      analysis: analysis.output,
      voiceTranscript,
      now,
    });
    await store.saveReport(incidentId, version, incident.language, content);
    await store.updateAnalysis(incidentId, version, {
      status: "completed",
      output: analysis.output,
      inputTokens:
        analysis.usage.inputTokens +
        transcribeUsage.inputTokens +
        screenUsage.inputTokens,
      outputTokens:
        analysis.usage.outputTokens +
        transcribeUsage.outputTokens +
        screenUsage.outputTokens,
      completedAt: now.toISOString(),
    });
    await store.setStatus(
      incidentId,
      version,
      "ready",
      null,
      now.toISOString(),
    );
    return content.completeness;
  });

  await release();
  return { outcome: "ready", completeness };
}
