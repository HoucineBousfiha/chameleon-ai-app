/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { parseAnalysisView } from "@/lib/reports/model";
import { runAnalysisPipeline } from "@/server/analysis/pipeline";
import { incidentRegion } from "@/server/analysis/region";
import { buildContents, regionInstruction } from "@/server/analysis/prompt";
import {
  confirmUpload,
  evidenceFileName,
  evidenceFolder,
  getAnalysisView,
  parseSubmission,
  prepareSubmission,
  requestIncidentDeletion,
  saveAnswers,
  startAnalysis,
  STALL_AFTER_MS,
} from "@/server/incidents/service";
import {
  direct,
  evidenceItem,
  fakeAi,
  modelAnswer,
  NOW,
  serviceDeps,
  startBody,
  submission,
  submitAndStart,
} from "@/server/testing/fixtures";

const ALICE = "user_alice";
const MALLORY = "user_mallory";

describe("authorization", () => {
  it("never shows or changes another person's incident", async () => {
    const deps = serviceDeps();
    const request = submission([evidenceItem("video")]);
    await submitAndStart(deps, ALICE, request);
    const id = request.incidentId;

    assert.equal((await getAnalysisView(deps, MALLORY, id)).status, 404);
    assert.equal((await startAnalysis(deps, MALLORY, id)).status, 404);
    assert.equal(
      (
        await confirmUpload(deps, MALLORY, id, {
          evidenceId: request.evidence[0].id,
          fileId: "abcdefgh12",
        })
      ).status,
      404,
    );
    assert.equal(
      (await saveAnswers(deps, MALLORY, id, { version: 1, answers: [] }))
        .status,
      404,
    );
    assert.equal(
      (await requestIncidentDeletion(deps, MALLORY, id)).status,
      404,
    );
    // Re-using someone else's incident id doesn't take it over.
    const hijack = await prepareSubmission(deps, MALLORY, null, {
      ...request,
      description: "mine now",
    });
    assert.equal(hijack.status, 404);
    assert.equal(
      deps.store.incidents.get(id)!.description,
      request.description,
    );
    assert.equal(deps.store.incidents.get(id)!.userId, ALICE);
  });

  it("only accepts an upload stored privately, in the person's folder, at the declared size", async () => {
    const deps = serviceDeps();
    const item = evidenceItem("photo");
    const request = submission([item]);
    const prepared = await prepareSubmission(deps, ALICE, null, request);
    assert.equal(prepared.status, 200);
    const tickets = (
      prepared.body as {
        uploads: { evidenceId: string; fields: Record<string, string> }[];
      }
    ).uploads;
    assert.equal(
      tickets[0].fields.folder,
      evidenceFolder(ALICE, request.incidentId),
    );

    const path = `${evidenceFolder(ALICE, request.incidentId)}/${evidenceFileName(item.id, item.mime)}`;
    const cases = [
      {
        filePath: `${evidenceFolder(MALLORY, request.incidentId)}/${evidenceFileName(item.id, item.mime)}`,
        size: item.sizeBytes,
        isPrivateFile: true,
      },
      { filePath: path, size: item.sizeBytes, isPrivateFile: false },
      { filePath: path, size: item.sizeBytes + 1, isPrivateFile: true },
    ];
    for (const [i, file] of cases.entries()) {
      deps.files.set(`badfile0${i}`, file);
      const result = await confirmUpload(deps, ALICE, request.incidentId, {
        evidenceId: item.id,
        fileId: `badfile0${i}`,
      });
      assert.equal(result.status, 422);
    }
    assert.equal(
      (await startAnalysis(deps, ALICE, request.incidentId)).status,
      409,
    );
  });

  it("rejects malformed submissions", async () => {
    assert.equal(parseSubmission({}), null);
    assert.equal(
      parseSubmission({
        ...submission([evidenceItem("video")]),
        language: "de",
      }),
      null,
    );
    assert.equal(
      parseSubmission({
        ...submission([evidenceItem("video", { sha256: "xyz" })]),
      }),
      null,
    );
    assert.equal(
      parseSubmission(
        submission([evidenceItem("voice"), evidenceItem("voice")]),
      ),
      null,
    );
    const deps = serviceDeps();
    assert.equal(
      (await prepareSubmission(deps, ALICE, null, submission([]))).status,
      422,
    );
  });
});

describe("region", () => {
  it("is resolved from where the phone is, uncertain from weaker signals, unknown otherwise", () => {
    assert.deepEqual(
      incidentRegion({ gps: "MA", timeZone: null, locale: null }, null),
      {
        country: "MA",
        source: "gps",
        status: "resolved",
      },
    );
    assert.deepEqual(
      incidentRegion(
        { gps: null, timeZone: "America/Toronto", locale: null },
        "MA",
      ),
      {
        country: "CA",
        source: "timeZone",
        status: "resolved",
      },
    );
    assert.equal(
      incidentRegion({ gps: null, timeZone: null, locale: null }, "FR").status,
      "uncertain",
    );
    assert.deepEqual(
      incidentRegion({ gps: null, timeZone: null, locale: "MA" }, null),
      {
        country: "MA",
        source: "locale",
        status: "uncertain",
      },
    );
    // No signal: no country, never a default.
    assert.deepEqual(
      incidentRegion({ gps: null, timeZone: null, locale: null }, null),
      {
        country: null,
        source: null,
        status: "unknown",
      },
    );
  });

  it("tells the model explicitly when the country is unknown or uncertain", () => {
    assert.match(
      regionInstruction({ country: null, source: null, status: "unknown" }),
      /unknown\. Do not assume any country/,
    );
    assert.match(
      regionInstruction({
        country: "MA",
        source: "locale",
        status: "uncertain",
      }),
      /may be Morocco \(MA\), but this is uncertain/,
    );
  });

  it("is frozen at first submission: a later move doesn't rewrite it", async () => {
    const deps = serviceDeps();
    const request = submission([evidenceItem("video")], {
      regionHints: { gps: "MA", timeZone: "Africa/Casablanca", locale: "MA" },
    });
    await prepareSubmission(deps, ALICE, null, request);
    // Later, from Paris, in French, with a corrected description.
    await prepareSubmission(deps, ALICE, "FR", {
      ...request,
      language: "fr",
      description: "Corrigé",
      regionHints: { gps: "FR", timeZone: "Europe/Paris", locale: "FR" },
    });
    const incident = deps.store.incidents.get(request.incidentId)!;
    assert.deepEqual(incident.region, {
      country: "MA",
      source: "gps",
      status: "resolved",
    });
    assert.equal(incident.language, "fr");
    assert.equal(incident.description, "Corrigé");
  });
});

describe("when it happened", () => {
  it("keeps a time the person set, and reads older builds as the evidence's", async () => {
    const deps = serviceDeps();
    const request = submission([evidenceItem("photo")]);
    const { occurredAtSource: _omitted, ...older } = request;
    assert.equal(parseSubmission(older)!.occurredAtSource, "evidence");
    assert.equal(
      parseSubmission({ ...request, occurredAtSource: "guess" })!.occurredAtSource,
      "evidence",
    );

    await prepareSubmission(deps, ALICE, null, {
      ...request,
      occurredAt: "2026-10-28T20:15:00.000Z",
      occurredAtSource: "person",
    });
    const incident = deps.store.incidents.get(request.incidentId)!;
    assert.equal(incident.occurredAtSource, "person");
    assert.equal(incident.occurredAt, "2026-10-28T20:15:00.000Z");
  });

  it("tells the model the person gave the time, not a capture", () => {
    const input = {
      language: "en" as const,
      region: { country: "MA", source: "gps" as const, status: "resolved" as const },
      typeHint: null,
      occurredAt: "2026-10-28T20:15:00.000Z",
      city: null,
      description: null,
      answers: [],
      evidence: [],
      unavailable: [],
      voiceTranscript: null,
    };
    const text = (parts: ReturnType<typeof buildContents>) =>
      parts.map((p) => ("text" in p ? p.text : "")).join("\n");
    assert.match(
      text(buildContents({ ...input, occurredAtSource: "person" })),
      /Started \(as given by the person, not a capture time\): 2026-10-28T20:15/,
    );
    assert.doesNotMatch(text(buildContents(input)), /given by the person/);
  });
});

describe("report retrieval and answers", () => {
  async function ready() {
    const deps = serviceDeps();
    const request = submission([evidenceItem("video")]);
    const version = await submitAndStart(deps, ALICE, request);
    const ai = fakeAi(deps.store, () =>
      modelAnswer({ followUpQuestions: [{ question: "Was anyone hurt?" }] }),
    );
    await runAnalysisPipeline(
      { userId: ALICE, incidentId: request.incidentId, version },
      direct,
      ai,
    );
    return { deps, request, ai };
  }

  it("returns a report the app can parse and display", async () => {
    const { deps, request } = await ready();
    const view = await getAnalysisView(deps, ALICE, request.incidentId);
    assert.equal(view.status, 200);
    // Over the wire, then through the app's guard.
    const parsed = parseAnalysisView(JSON.parse(JSON.stringify(view.body)));
    assert.ok(parsed);
    assert.equal(parsed.status, "ready");
    assert.equal(
      parsed.report?.followUpQuestions[0].question,
      "Was anyone hurt?",
    );
    assert.equal(
      parseAnalysisView({
        ...parsed,
        report: { ...parsed.report, schemaVersion: 99 },
      }),
      null,
    );
  });

  it("keeps answers beside the report and feeds them to the next update", async () => {
    const { deps, request, ai } = await ready();
    const saved = await saveAnswers(deps, ALICE, request.incidentId, {
      version: 1,
      answers: [
        { questionId: "Q1", answer: "  No, nobody was hurt. " },
        { questionId: "Q9", answer: "x" },
      ],
    });
    assert.equal(saved.status, 400); // unknown question
    const ok = await saveAnswers(deps, ALICE, request.incidentId, {
      version: 1,
      answers: [{ questionId: "Q1", answer: "  No, nobody was hurt. " }],
    });
    assert.equal(ok.status, 200);
    const stored = deps.store.reports.get(`${request.incidentId}:1`)!;
    assert.equal(stored.answers[0].answer, "No, nobody was hurt.");
    // The generated content is untouched.
    assert.deepEqual(stored.content.userProvided.answers, []);

    const started = await startAnalysis(deps, ALICE, request.incidentId, startBody(request.evidence));
    assert.deepEqual(started.body, { status: "queued", version: 2 });
    await runAnalysisPipeline(
      { userId: ALICE, incidentId: request.incidentId, version: 2 },
      direct,
      ai,
    );
    const prompt = ai.lastRequest!.parts[0];
    assert.ok("text" in prompt && prompt.text.includes("No, nobody was hurt."));
    const v2 = deps.store.reports.get(`${request.incidentId}:2`)!.content;
    assert.equal(v2.userProvided.answers[0].answer, "No, nobody was hurt.");
    // Answers to an old version are refused.
    assert.equal(
      (
        await saveAnswers(deps, ALICE, request.incidentId, {
          version: 1,
          answers: [],
        })
      ).status,
      409,
    );
  });

  it("reports a stalled run and lets it be restarted", async () => {
    const deps = serviceDeps();
    const request = submission([evidenceItem("video")]);
    await submitAndStart(deps, ALICE, request);
    deps.store.incidents.get(request.incidentId)!.statusChangedAt = new Date(
      NOW.getTime() - STALL_AFTER_MS - 1000,
    ).toISOString();
    const view = await getAnalysisView(deps, ALICE, request.incidentId);
    assert.equal((view.body as { stalled: boolean }).stalled, true);
    const restarted = await startAnalysis(deps, ALICE, request.incidentId, startBody(request.evidence));
    assert.deepEqual(restarted.body, { status: "queued", version: 2 });
    assert.equal(
      deps.store.analyses.get(`${request.incidentId}:1`)!.failure,
      "stalled",
    );
  });

  it("records a queue outage as a recoverable failure", async () => {
    const deps = serviceDeps();
    const request = submission([evidenceItem("video")]);
    await submitAndStart(deps, ALICE, request);
    deps.queueDown = true;
    deps.store.incidents.get(request.incidentId)!.status = "failed";
    const result = await startAnalysis(deps, ALICE, request.incidentId, startBody(request.evidence));
    assert.equal(result.status, 503);
    assert.equal(
      deps.store.incidents.get(request.incidentId)!.failure,
      "queue_unavailable",
    );
  });

  it("hides a deleted incident at once and queues its cleanup", async () => {
    const { deps, request } = await ready();
    assert.equal(
      (await requestIncidentDeletion(deps, ALICE, request.incidentId)).status,
      202,
    );
    assert.equal(
      (await getAnalysisView(deps, ALICE, request.incidentId)).status,
      404,
    );
    assert.equal(deps.sent.at(-1)?.name, "incident/deletion.requested");
    // Never sent: nothing to delete.
    assert.equal(
      (await requestIncidentDeletion(deps, ALICE, crypto.randomUUID())).status,
      204,
    );
  });

  it("deletes the server copy of evidence removed on the phone", async () => {
    const deps = serviceDeps();
    const keep = evidenceItem("video");
    const drop = evidenceItem("photo");
    const request = submission([keep, drop]);
    await submitAndStart(deps, ALICE, request);
    await prepareSubmission(deps, ALICE, null, {
      ...request,
      evidence: [keep],
    });
    assert.equal(deps.store.evidence.has(drop.id), false);
    assert.equal(deps.deletedFiles.length, 1);
  });
});
