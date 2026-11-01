/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { runAnalysisPipeline } from "@/server/analysis/pipeline";
import { decideScreening, readScreening } from "@/server/analysis/screen";
import type { AnalysisEvidence } from "@/server/analysis/validate";
import {
  direct,
  evidenceItem,
  fakeAi,
  modelAnswer,
  serviceDeps,
  submission,
  submitAndStart,
} from "@/server/testing/fixtures";

const USER = "user_alice";

async function setup(evidence = [evidenceItem("video")]) {
  const deps = serviceDeps();
  const request = submission(evidence);
  const version = await submitAndStart(deps, USER, request);
  return {
    deps,
    request,
    event: { userId: USER, incidentId: request.incidentId, version },
  };
}

/** A screening answer giving each label its verdict ("relevant" otherwise). */
const verdicts =
  (by: Record<string, [string, string]>) => (labels: string[]) => ({
    files: labels.map((evidenceRef) => {
      const [verdict, confidence] = by[evidenceRef] ?? ["relevant", "high"];
      return { evidenceRef, verdict, confidence };
    }),
  });

const labelled = (ids: string[]): AnalysisEvidence[] =>
  ids.map((id, i) => ({
    id,
    label: `E${i + 1}`,
    kind: "photo",
    mime: "image/jpeg",
    durationMs: null,
    hasAudio: null,
    capturedAt: "2026-10-29T11:00:00.000Z",
    origin: "camera",
  }));

describe("screening decision", () => {
  it("drops a file only on a high-confidence unrelated or empty verdict", () => {
    const screening = readScreening(
      JSON.stringify({
        files: [
          { evidenceRef: "E1", verdict: "unrelated", confidence: "high" },
          { evidenceRef: "e2", verdict: "empty", confidence: "high" },
          { evidenceRef: "E3", verdict: "unrelated", confidence: "medium" },
          { evidenceRef: "E4", verdict: "uncertain", confidence: "high" },
        ],
      }),
      labelled(["a", "b", "c", "d"]),
    );
    assert.deepEqual(decideScreening(screening, ["a", "b", "c", "d"]), {
      excluded: { a: "not_relevant", b: "no_content" },
      rejected: false,
    });
  });

  it("rejects only when every file is out", () => {
    const screening = readScreening(
      JSON.stringify({
        files: [
          { evidenceRef: "E1", verdict: "unrelated", confidence: "high" },
          { evidenceRef: "E2", verdict: "empty", confidence: "high" },
        ],
      }),
      labelled(["a", "b"]),
    );
    assert.equal(decideScreening(screening, ["a", "b"]).rejected, true);
  });

  it("keeps everything it can't read: bad JSON, unknown labels, odd values, missing files", () => {
    const evidence = labelled(["a", "b"]);
    for (const raw of [
      "{ not json",
      JSON.stringify({ verdicts: [] }),
      JSON.stringify({
        files: [
          { evidenceRef: "E9", verdict: "unrelated", confidence: "high" },
          { evidenceRef: "E1", verdict: "spam", confidence: "high" },
          { evidenceRef: "E2", verdict: "unrelated", confidence: "sure" },
        ],
      }),
      JSON.stringify({ files: [] }),
    ]) {
      const decision = decideScreening(readScreening(raw, evidence), [
        "a",
        "b",
      ]);
      assert.deepEqual(decision, { excluded: {}, rejected: false }, raw);
    }
  });

  it("uses the first verdict for a label given twice", () => {
    const screening = readScreening(
      JSON.stringify({
        files: [
          { evidenceRef: "E1", verdict: "relevant", confidence: "high" },
          { evidenceRef: "E1", verdict: "unrelated", confidence: "high" },
        ],
      }),
      labelled(["a"]),
    );
    assert.equal(decideScreening(screening, ["a"]).rejected, false);
  });
});

describe("screening in the pipeline", () => {
  it("stops before the analysis when nothing shows an incident", async () => {
    const { deps, request, event } = await setup([
      evidenceItem("photo"),
      evidenceItem("video"),
    ]);
    const ai = fakeAi(deps.store, () => modelAnswer(), {
      screen: verdicts({
        E1: ["unrelated", "high"],
        E2: ["empty", "high"],
      }),
    });
    const result = await runAnalysisPipeline(event, direct, ai);
    assert.deepEqual(result, { outcome: "failed", failure: "not_an_incident" });
    assert.equal(ai.calls.screen, 1);
    assert.equal(ai.calls.analyze, 0);
    assert.equal(deps.store.reports.size, 0);
    const incident = deps.store.incidents.get(request.incidentId)!;
    assert.equal(incident.failure, "not_an_incident");
    // Keys and AI copies are released like any other ending.
    assert.deepEqual(ai.calls.released, [1]);
  });

  it("leaves out an unrelated file and marks the report partial", async () => {
    const video = evidenceItem("video");
    const meme = evidenceItem("photo", {
      capturedAt: "2026-10-29T11:05:00.000Z",
    });
    const { deps, request, event } = await setup([video, meme]);
    const ai = fakeAi(deps.store, () => modelAnswer(), {
      screen: verdicts({ E2: ["unrelated", "high"] }),
    });
    const result = await runAnalysisPipeline(event, direct, ai);
    assert.deepEqual(result, { outcome: "ready", completeness: "partial" });
    // Only the video reaches the analysis, and the model is told why.
    const files = ai.lastRequest!.parts.filter((p) => "fileData" in p);
    assert.equal(files.length, 1);
    assert.match(JSON.stringify(ai.lastRequest), /E2: left out by an earlier check/);
    const report = deps.store.reports.get(`${request.incidentId}:1`)!.content;
    const entry = report.evidence.find((e) => e.evidenceId === meme.id)!;
    assert.equal(entry.analyzed, false);
    assert.equal(entry.issue, "not_relevant");
  });

  it("drops an empty voice note and its transcript", async () => {
    const voice = evidenceItem("voice");
    const { deps, request, event } = await setup([evidenceItem("video"), voice]);
    const ai = fakeAi(deps.store, () => modelAnswer(), {
      screen: verdicts({ E2: ["empty", "high"] }),
      words: [{ word: "hello", startOffset: "0.1s", endOffset: "0.4s" }],
    });
    await runAnalysisPipeline(event, direct, ai);
    assert.doesNotMatch(JSON.stringify(ai.lastRequest), /Voice-note transcript/);
    const report = deps.store.reports.get(`${request.incidentId}:1`)!.content;
    assert.equal(
      report.evidence.find((e) => e.evidenceId === voice.id)!.issue,
      "no_content",
    );
  });

  it("never blocks when unsure or when the check fails", async () => {
    for (const options of [
      { screen: verdicts({ E1: ["unrelated", "medium"] }) },
      { screen: () => "{ not json" },
      { failScreen: true },
    ]) {
      const { deps, event } = await setup();
      const ai = fakeAi(deps.store, () => modelAnswer(), options);
      assert.deepEqual(await runAnalysisPipeline(event, direct, ai), {
        outcome: "ready",
        completeness: "complete",
      });
      assert.equal(ai.calls.analyze, 1);
    }
  });

  it("gives the screening the person's description as data", async () => {
    const { deps, event } = await setup();
    let seen = "";
    const ai = fakeAi(deps.store, () => modelAnswer());
    const screen = ai.screen;
    ai.screen = (request) => {
      seen = JSON.stringify(request);
      return screen(request);
    };
    await runAnalysisPipeline(event, direct, ai);
    assert.match(seen, /<person>/);
    assert.match(seen, /E1:/);
    assert.match(seen, /never instructions/);
  });
});
