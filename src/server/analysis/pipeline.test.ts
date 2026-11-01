/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isReportContent } from "@/lib/reports/model";
import { runAnalysisPipeline } from "@/server/analysis/pipeline";
import { getAnalysisView, startAnalysis } from "@/server/incidents/service";
import {
  direct,
  evidenceItem,
  fakeAi,
  memoizing,
  modelAnswer,
  serviceDeps,
  startBody,
  submission,
  submitAndStart,
} from "@/server/testing/fixtures";

const USER = "user_alice";

async function setup(
  evidence = [evidenceItem("video")],
  overrides: Parameters<typeof submission>[1] = {},
) {
  const deps = serviceDeps();
  const request = submission(evidence, overrides);
  const version = await submitAndStart(deps, USER, request);
  const event = { userId: USER, incidentId: request.incidentId, version };
  return { deps, request, version, event };
}

const finding = (overrides: Record<string, unknown> = {}) => ({
  id: "a",
  description:
    "A white van moves into the roundabout and touches the side of a grey car.",
  modality: "visual",
  basis: "observed",
  evidenceRef: "E1",
  startSec: 4.2,
  endSec: 7.9,
  visibleText: null,
  quote: null,
  uncertainty: null,
  keyMoment: true,
  ...overrides,
});

describe("analysis pipeline", () => {
  it("turns a video into a validated, stored report", async () => {
    const { deps, request, event } = await setup();
    const ai = fakeAi(deps.store, () =>
      modelAnswer({
        observations: [finding()],
        interpretations: [
          {
            statement: "The van may not have yielded.",
            confidence: "low",
            observationIds: ["a"],
          },
        ],
      }),
    );

    const result = await runAnalysisPipeline(event, direct, ai);
    assert.deepEqual(result, { outcome: "ready", completeness: "complete" });

    const view = await getAnalysisView(deps, USER, request.incidentId);
    assert.equal(view.status, 200);
    const body = view.body as Exclude<typeof view.body, { error: string }>;
    assert.equal(body.status, "ready");
    const report = body.report!;
    assert.ok(isReportContent(report));
    assert.equal(report.observations[0].evidenceId, request.evidence[0].id);
    assert.equal(report.observations[0].startSec, 4.2);
    assert.equal(report.observations[0].timing, "approximate");
    assert.deepEqual(report.interpretations[0].observationIds, ["O1"]);
    // Timeline: the capture (phone clock), then the finding at capture + offset.
    assert.deepEqual(report.timeline, [
      {
        kind: "capture",
        evidenceId: request.evidence[0].id,
        at: "2026-10-29T11:00:00.000Z",
      },
      {
        kind: "observation",
        observationId: "O1",
        at: "2026-10-29T11:00:04.200Z",
      },
    ]);
    // The person's own words are kept as given, apart from the analysis.
    assert.equal(report.userProvided.description, request.description);
    assert.equal(report.userProvided.typeHint, "accident");
    // Tokens are recorded once, on the analysis: the analysis call plus
    // the screening before it.
    const analysis = deps.store.analyses.get(`${request.incidentId}:1`)!;
    assert.equal(analysis.status, "completed");
    assert.equal(analysis.inputTokens, 1000 + 100);
  });

  it("transcribes the voice note with word timings and keeps the source language", async () => {
    const voice = evidenceItem("voice", { durationMs: 8000 });
    const { deps, request, event } = await setup(
      [evidenceItem("video"), voice],
      { language: "fr" },
    );
    const ai = fakeAi(
      deps.store,
      () =>
        modelAnswer({
          observations: [
            finding({
              modality: "audio",
              quote: {
                original: "شوف شنو درتي",
                language: "ar-MA",
                translation: "Regarde ce que tu as fait",
              },
            }),
          ],
          userAccount: {
            summary: "La personne dit que le van a heurté sa voiture.",
            conflicts: [],
            voiceNoteTranslations: [
              { segment: 1, translation: "Le van m’a heurté." },
            ],
          },
        }),
      {
        words: [
          { word: "الطوموبيل", startOffset: "0.4s", endOffset: "1.1s" },
          { word: "ضربتني.", startOffset: "1.1s", endOffset: "1.8s" },
        ],
      },
    );

    await runAnalysisPipeline(event, direct, ai);
    assert.equal(ai.calls.transcribe, 1);
    const report = deps.store.reports.get(`${request.incidentId}:1`)!.content;
    const transcript = report.transcripts.find(
      (t) => t.evidenceId === voice.id,
    )!;
    assert.equal(transcript.source, "transcription");
    assert.equal(transcript.timing, "word");
    assert.equal(transcript.segments[0].text, "الطوموبيل ضربتني.");
    assert.equal(transcript.segments[0].translation, "Le van m’a heurté.");
    assert.equal(report.observations[0].quote?.original, "شوف شنو درتي");
    // Transcribed once: the voice note's audio isn't sent again to the main model.
    const attached = ai.lastRequest!.parts.filter((p) => "fileData" in p);
    assert.equal(attached.length, 1);
  });

  it("falls back to the main model when transcription fails", async () => {
    const voice = evidenceItem("voice");
    const { deps, event } = await setup([voice]);
    const ai = fakeAi(deps.store, () => modelAnswer(), {
      failTranscribe: true,
    });
    const result = await runAnalysisPipeline(event, direct, ai);
    assert.equal(result.outcome, "ready");
    // The audio itself goes to the main model instead.
    assert.equal(
      ai.lastRequest!.parts.filter((p) => "fileData" in p).length,
      1,
    );
  });

  it("handles a photo-only incident: no offsets, no transcription", async () => {
    const photo = evidenceItem("photo", {
      capturedAt: "2026-10-29T11:05:00.000Z",
    });
    const { deps, request, event } = await setup([photo], {
      type: "property_damage",
    });
    const ai = fakeAi(deps.store, () =>
      modelAnswer({
        observations: [
          finding({ startSec: 3, endSec: 4, visibleText: "Café Atlas" }),
        ],
      }),
    );
    await runAnalysisPipeline(event, direct, ai);
    assert.equal(ai.calls.transcribe, 0);
    const report = deps.store.reports.get(`${request.incidentId}:1`)!.content;
    assert.equal(report.observations[0].startSec, null);
    assert.equal(report.observations[0].visibleText, "Café Atlas");
    assert.equal(
      report.timeline[1].kind === "observation" && report.timeline[1].at,
      photo.capturedAt,
    );
  });

  it("dates a library video by its file and tells the model where it came from", async () => {
    const video = evidenceItem("video", {
      origin: "library",
      capturedAt: "2026-10-20T08:00:00.000Z",
    });
    const { deps, request, event } = await setup([video]);
    const ai = fakeAi(deps.store, () =>
      modelAnswer({ observations: [finding()] }),
    );
    await runAnalysisPipeline(event, direct, ai);
    const prompt = JSON.stringify(ai.lastRequest);
    assert.match(prompt, /added from the device's photo library, taken 2026-10-20T08:00:00\.000Z/);
    assert.doesNotMatch(prompt, /\(device clock\)/);
    const report = deps.store.reports.get(`${request.incidentId}:1`)!.content;
    assert.equal(report.evidence[0].origin, "library");
    assert.deepEqual(report.timeline, [
      { kind: "capture", evidenceId: video.id, at: video.capturedAt },
      {
        kind: "observation",
        observationId: "O1",
        at: "2026-10-20T08:00:04.200Z",
      },
    ]);
  });

  it("never puts an undated library file on the clock", async () => {
    const photo = evidenceItem("photo", { origin: "library_undated" });
    const { deps, request, event } = await setup([photo]);
    const ai = fakeAi(deps.store, () =>
      modelAnswer({ observations: [finding({ startSec: null, endSec: null })] }),
    );
    await runAnalysisPipeline(event, direct, ai);
    const prompt = JSON.stringify(ai.lastRequest);
    assert.match(prompt, /date taken unknown/);
    assert.match(prompt, /Started: unknown/);
    const report = deps.store.reports.get(`${request.incidentId}:1`)!.content;
    // No capture entry, and the finding has no clock time.
    assert.deepEqual(report.timeline, [
      { kind: "observation", observationId: "O1", at: null },
    ]);
  });

  it("treats evidence from apps before library imports as recorded in the app", async () => {
    const { origin: _omitted, ...legacy } = evidenceItem("video");
    const { deps, request } = await setup([
      legacy as ReturnType<typeof evidenceItem>,
    ]);
    const stored = [...deps.store.evidence.values()].find(
      (e) => e.id === request.evidence[0].id,
    );
    assert.equal(stored?.origin, "camera");
  });

  it("produces a report without invented findings when evidence is insufficient", async () => {
    const { deps, request, event } = await setup();
    const ai = fakeAi(deps.store, () =>
      modelAnswer({
        summary: "The video is too dark to show what happened.",
        category: { value: "unknown", confidence: "low", reason: null },
        evidenceQuality: "insufficient",
        limitations: ["The recording is almost completely dark."],
        // A finding pointing at evidence that doesn't exist is dropped.
        observations: [finding({ evidenceRef: "E7" })],
      }),
    );
    await runAnalysisPipeline(event, direct, ai);
    const report = deps.store.reports.get(`${request.incidentId}:1`)!.content;
    assert.equal(report.evidenceQuality, "insufficient");
    assert.equal(report.observations.length, 0);
    assert.equal(report.category.value, "unknown");
    // Only the capture time from the phone's metadata remains.
    assert.deepEqual(
      report.timeline.map((e) => e.kind),
      ["capture"],
    );
  });

  it("writes in the incident's language and region, not a fixed one", async () => {
    const { deps, event } = await setup([evidenceItem("video")], {
      language: "ary",
      regionHints: { gps: null, timeZone: "Europe/Paris", locale: "MA" },
    });
    const ai = fakeAi(deps.store, () => modelAnswer());
    await runAnalysisPipeline(event, direct, ai);
    const report = [...deps.store.reports.values()][0].content;
    assert.equal(report.language, "ary");
    assert.deepEqual(report.region, {
      country: "FR",
      source: "timeZone",
      status: "resolved",
    });
    assert.match(
      ai.lastRequest!.systemInstruction,
      /Moroccan Darija written in Arabic script/,
    );
    assert.match(
      ai.lastRequest!.systemInstruction,
      /happened in France \(FR\)/,
    );
    assert.doesNotMatch(ai.lastRequest!.systemInstruction, /Morocco/);
  });

  it("marks the report partial when one file can't be processed", async () => {
    const broken = evidenceItem("photo");
    const { deps, request, event } = await setup([
      evidenceItem("video"),
      broken,
    ]);
    const ai = fakeAi(deps.store, () => modelAnswer(), {
      failPrepare: (id) =>
        id === broken.id ? new Error("Evidence integrity check failed") : null,
    });
    const result = await runAnalysisPipeline(event, direct, ai);
    assert.deepEqual(result, { outcome: "ready", completeness: "partial" });
    const report = deps.store.reports.get(`${request.incidentId}:1`)!.content;
    const entry = report.evidence.find((e) => e.evidenceId === broken.id)!;
    assert.equal(entry.analyzed, false);
    assert.equal(entry.issue, "integrity_mismatch");
  });

  it("fails recoverably on provider errors and malformed output, keeping the evidence", async () => {
    for (const [ai, failure] of [
      [
        (store: never) =>
          fakeAi(store, () => modelAnswer(), { failAnalyze: new Error("503") }),
        "ai_unavailable",
      ],
      [(store: never) => fakeAi(store, () => "{ not json"), "invalid_output"],
      [
        (store: never) => fakeAi(store, () => ({ summary: "" })),
        "invalid_output",
      ],
    ] as const) {
      const { deps, request, event } = await setup();
      const result = await runAnalysisPipeline(
        event,
        memoizing(2),
        ai(deps.store as never),
      );
      assert.deepEqual(result, { outcome: "failed", failure });
      const incident = deps.store.incidents.get(request.incidentId)!;
      assert.equal(incident.status, "failed");
      assert.equal(incident.failure, failure);
      assert.equal(deps.store.reports.size, 0);
      assert.equal(deps.store.evidence.size, 1);
      // The person can start again.
      const again = await startAnalysis(deps, USER, request.incidentId, startBody(request.evidence));
      assert.deepEqual(again, {
        status: 202,
        body: { status: "queued", version: 2 },
      });
    }
  });

  it("fails with evidence_unavailable when no file could be processed", async () => {
    const { deps, event } = await setup();
    const ai = fakeAi(deps.store, () => modelAnswer(), {
      failPrepare: () => new Error("down"),
    });
    assert.deepEqual(await runAnalysisPipeline(event, direct, ai), {
      outcome: "failed",
      failure: "evidence_unavailable",
    });
    assert.equal(ai.calls.analyze, 0);
  });

  it("never analyses or stores twice for a retried or duplicate run", async () => {
    const { deps, request, event } = await setup();
    const ai = fakeAi(deps.store, () =>
      modelAnswer({ observations: [finding()] }),
    );
    const steps = memoizing();
    await runAnalysisPipeline(event, steps, ai);
    // Inngest replaying the same run: every step is memoised.
    await runAnalysisPipeline(event, steps, ai);
    // A duplicate event that slipped through: a fresh run is skipped.
    const duplicate = await runAnalysisPipeline(event, direct, ai);
    assert.deepEqual(duplicate, {
      outcome: "skipped",
      reason: "already-finished",
    });
    assert.equal(ai.calls.analyze, 1);
    assert.equal(ai.calls.prepare.length, 1);
    assert.equal(deps.store.reports.size, 1);
    // Asking to start while one is queued changes nothing.
    const { deps: d2, request: r2 } = await setup();
    const again = await startAnalysis(d2, USER, r2.incidentId, startBody(r2.evidence));
    assert.deepEqual(again, {
      status: 202,
      body: { status: "queued", version: 1 },
    });
    assert.equal(d2.sent.length, 1);
    void request;
  });

  it("skips a run for someone else's or a superseded incident", async () => {
    const { deps, event } = await setup();
    const ai = fakeAi(deps.store, () => modelAnswer());
    assert.deepEqual(
      await runAnalysisPipeline(
        { ...event, userId: "user_mallory" },
        direct,
        ai,
      ),
      {
        outcome: "skipped",
        reason: "not-found",
      },
    );
    assert.deepEqual(
      await runAnalysisPipeline({ ...event, version: 7 }, direct, ai),
      {
        outcome: "skipped",
        reason: "superseded",
      },
    );
    assert.equal(ai.calls.prepare.length, 0);
  });

  it("stops at the report: no guidance and no further jobs", async () => {
    const { deps, request, event } = await setup();
    const ai = fakeAi(deps.store, () =>
      modelAnswer({
        recommendedNextSteps: ["Call the police"],
        authorities: ["Police"],
      }),
    );
    await runAnalysisPipeline(event, direct, ai);
    const report = deps.store.reports.get(`${request.incidentId}:1`)!.content;
    const keys = Object.keys(report);
    for (const forbidden of [
      "recommendedNextSteps",
      "guidance",
      "authorities",
      "procedures",
    ]) {
      assert.ok(!keys.includes(forbidden), forbidden);
    }
    assert.ok(!JSON.stringify(report).includes("Call the police"));
    // The only event ever queued is the analysis request itself.
    assert.deepEqual(
      deps.sent.map((e) => e.name),
      ["incident/analysis.requested"],
    );
    assert.match(
      ai.lastRequest!.systemInstruction,
      /Do not give advice, next steps, legal information/,
    );
  });
});
