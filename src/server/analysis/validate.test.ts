/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseTranscription } from "@/server/analysis/transcript";
import {
  checkOffsets,
  InvalidAnalysisOutput,
  parseModelJson,
  validateAnalysis,
  type AnalysisEvidence,
} from "@/server/analysis/validate";
import { modelAnswer } from "@/server/testing/fixtures";

const video: AnalysisEvidence = {
  id: "video-1",
  label: "E1",
  kind: "video",
  mime: "video/quicktime",
  durationMs: 30_000,
  hasAudio: true,
  capturedAt: "2026-10-29T11:00:00.000Z",
  origin: "camera",
};
const photo: AnalysisEvidence = {
  ...video,
  id: "photo-1",
  label: "E2",
  kind: "photo",
  durationMs: null,
  hasAudio: null,
};
const voice: AnalysisEvidence = {
  ...video,
  id: "voice-1",
  label: "E3",
  kind: "voice",
  durationMs: 12_000,
};
const silentVideo: AnalysisEvidence = {
  ...video,
  id: "video-2",
  label: "E4",
  hasAudio: false,
};

const observation = (overrides: Record<string, unknown>) => ({
  id: "x",
  description: "A white van stops at the roundabout.",
  modality: "visual",
  basis: "observed",
  evidenceRef: "E1",
  startSec: 3,
  endSec: 6,
  visibleText: null,
  quote: null,
  uncertainty: null,
  keyMoment: false,
  ...overrides,
});

describe("validateAnalysis", () => {
  it("keeps a well-formed finding with its evidence and approximate offsets", () => {
    const out = validateAnalysis(
      modelAnswer({
        observations: [
          observation({ visibleText: " 12345-A-6 ", keyMoment: true }),
        ],
      }),
      [video],
    );
    assert.equal(out.observations.length, 1);
    const [o] = out.observations;
    assert.equal(o.id, "O1");
    assert.equal(o.evidenceId, "video-1");
    assert.equal(o.startSec, 3);
    assert.equal(o.endSec, 6);
    assert.equal(o.timing, "approximate");
    assert.equal(o.visibleText, "12345-A-6");
    assert.equal(o.keyMoment, true);
  });

  it("drops offsets that fall outside the recording, and photos never have any", () => {
    const out = validateAnalysis(
      modelAnswer({
        observations: [
          observation({ startSec: 45, endSec: 50 }), // video is 30 s long
          observation({ startSec: 10, endSec: 4 }), // ends before it starts
          observation({ evidenceRef: "E2", startSec: 2, endSec: 3 }), // photo
          observation({ startSec: -1, endSec: 2 }),
        ],
      }),
      [video, photo],
    );
    assert.deepEqual(
      out.observations.map((o) => [o.startSec, o.endSec, o.timing]),
      [
        [null, null, null],
        [10, null, "approximate"],
        [null, null, null],
        [null, null, null],
      ],
    );
  });

  it("drops findings that point at evidence that doesn't exist or can't carry them", () => {
    const out = validateAnalysis(
      modelAnswer({
        observations: [
          observation({ evidenceRef: "E9" }), // invented evidence
          observation({ evidenceRef: "E3" }), // "visual" from a voice note
          observation({ evidenceRef: "E4", modality: "audio" }), // sound from a silent video
          observation({ evidenceRef: null }), // visual without any evidence
          observation({ description: "   " }),
          observation({ modality: "smell" }),
        ],
      }),
      [video, voice, silentVideo],
    );
    assert.equal(out.observations.length, 0);
  });

  it("treats anything not explicitly observed as an interpretation", () => {
    const out = validateAnalysis(
      modelAnswer({ observations: [observation({ basis: "fact" })] }),
      [video],
    );
    assert.equal(out.observations[0].basis, "interpretation");
  });

  it("keeps speech as said, separate from its translation", () => {
    const out = validateAnalysis(
      modelAnswer({
        observations: [
          observation({
            modality: "audio",
            quote: {
              original: "شوف شنو درتي",
              language: "ar-MA",
              translation: "Look what you did",
            },
          }),
          observation({
            modality: "audio",
            quote: { original: "Stop!", language: "en", translation: "Stop!" },
          }),
        ],
      }),
      [video],
    );
    assert.deepEqual(out.observations[0].quote, {
      original: "شوف شنو درتي",
      language: "ar-MA",
      translation: "Look what you did",
    });
    // A "translation" identical to the original adds nothing.
    assert.equal(out.observations[1].quote?.translation, null);
  });

  it("maps interpretations to the findings they rest on, and falls back safely", () => {
    const out = validateAnalysis(
      modelAnswer({
        observations: [
          observation({ id: "obs-a" }),
          observation({ id: "obs-b", evidenceRef: "E9" }),
        ],
        interpretations: [
          {
            statement: "The van may have entered without yielding.",
            confidence: "certain",
            observationIds: ["obs-a", "obs-b", "nope"],
          },
        ],
        category: { value: "murder", confidence: "high", reason: null },
        evidenceQuality: "superb",
        followUpQuestions: [
          { question: "Q1?" },
          { question: "Q2?" },
          { question: "Q3?" },
          { question: "Q4?" },
        ],
      }),
      [video],
    );
    assert.deepEqual(out.interpretations[0].observationIds, ["O1"]);
    assert.equal(out.interpretations[0].confidence, "low");
    assert.equal(out.category.value, "unknown");
    assert.equal(out.evidenceQuality, "limited");
    assert.deepEqual(
      out.followUpQuestions.map((q) => q.id),
      ["Q1", "Q2", "Q3"],
    );
  });

  it("keeps a question's short choices, or none at all", () => {
    const long = "x".repeat(61);
    const out = validateAnalysis(
      modelAnswer({
        followUpQuestions: [
          { question: "Was anyone hurt?", choices: ["Yes", "No", "Yes", "I don't know", "Maybe", "Later"] },
          { question: "What did the driver say?", choices: [] },
          { question: "Which lane?", choices: ["Left", long] },
        ],
      }),
      [video],
    );
    assert.deepEqual(
      out.followUpQuestions.map((q) => q.choices),
      [["Yes", "No", "I don't know", "Maybe"], [], []],
    );
  });

  it("does not invent findings when the evidence is insufficient", () => {
    const out = validateAnalysis(
      modelAnswer({
        evidenceQuality: "insufficient",
        observations: [],
        limitations: ["The video is too dark to see anything."],
        missingInformation: ["What happened before the recording started."],
      }),
      [video],
    );
    assert.equal(out.observations.length, 0);
    assert.equal(out.interpretations.length, 0);
    assert.equal(out.evidenceQuality, "insufficient");
  });

  it("rejects malformed output", () => {
    assert.throws(() => parseModelJson("not json {"), InvalidAnalysisOutput);
    assert.throws(() => validateAnalysis([], [video]), InvalidAnalysisOutput);
    assert.throws(
      () => validateAnalysis({ summary: "" }, [video]),
      InvalidAnalysisOutput,
    );
    assert.deepEqual(parseModelJson('```json\n{"a":1}\n```'), { a: 1 });
  });

  it("keeps only voice-note translations for segments that exist", () => {
    const out = validateAnalysis(
      modelAnswer({
        userAccount: {
          summary: null,
          conflicts: [],
          voiceNoteTranslations: [
            { segment: 1, translation: "He hit my car" },
            { segment: 7, translation: "invented" },
          ],
        },
      }),
      [voice],
      { voiceTranscriptSegments: 2 },
    );
    assert.deepEqual(out.voiceNoteTranslations, [
      { segment: 1, translation: "He hit my car" },
    ]);
  });
});

describe("checkOffsets", () => {
  it("never trusts an offset without a start", () => {
    assert.deepEqual(checkOffsets(video, null, 5), {
      startSec: null,
      endSec: null,
      timing: null,
    });
  });
});

describe("parseTranscription", () => {
  const words = (list: [string, string, string][]) =>
    list.map(([word, startOffset, endOffset]) => ({
      word,
      startOffset,
      endOffset,
    }));

  it("groups words into segments with word timings", () => {
    const transcript = parseTranscription(
      "voice-1",
      [
        {
          audioTranscription: {
            words: words([
              ["The", "0.1s", "0.3s"],
              ["van", "0.3s", "0.6s"],
              ["hit", "0.6s", "0.8s"],
              ["me.", "0.8s", "1s"],
              ["Then", "3.5s", "3.8s"],
              ["he", "3.8s", "4s"],
              ["left", "4s", "4.4s"],
            ]),
          },
        },
      ],
      12_000,
    );
    assert.ok(transcript);
    assert.equal(transcript.source, "transcription");
    assert.equal(transcript.timing, "word");
    assert.deepEqual(
      transcript.segments.map((s) => [s.startSec, s.endSec, s.text]),
      [
        [0.1, 1, "The van hit me."],
        [3.5, 4.4, "Then he left"],
      ],
    );
  });

  it("drops timings beyond the recording and returns null when nothing was said", () => {
    const transcript = parseTranscription(
      "voice-1",
      [{ audioTranscription: { words: words([["Hello", "40s", "41s"]]) } }],
      12_000,
    );
    assert.equal(transcript?.segments[0].startSec, null);
    assert.equal(transcript?.timing, null);
    assert.equal(
      parseTranscription(
        "voice-1",
        [{ audioTranscription: { words: [] } }],
        12_000,
      ),
      null,
    );
  });
});
