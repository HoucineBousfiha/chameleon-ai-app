/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { toBase64 } from "@/lib/vault/format";
import type { KeyBackup } from "@/lib/vault/keyring";
import { runAnalysisPipeline } from "@/server/analysis/pipeline";
import {
  confirmUpload,
  evidenceFileName,
  evidenceFolder,
  prepareSubmission,
  startAnalysis,
} from "@/server/incidents/service";
import {
  direct,
  evidenceItem,
  fakeAi,
  modelAnswer,
  serviceDeps,
  startBody,
  submission,
  submitAndStart,
  TEST_GRANT_KEY,
  testDataKey,
} from "@/server/testing/fixtures";
import { grantSealer } from "@/server/vault/grants";
import {
  deleteBackup,
  evidenceDownload,
  getBackup,
  listRestorable,
  putBackup,
  type VaultServiceDeps,
} from "@/server/vault/service";

// Zero-access storage on the server: it only accepts and keeps encrypted
// files, holds a file's key only while the analysis the person asked for
// runs, and hands out nothing it could read itself.

const ALICE = "user_alice";
const MALLORY = "user_mallory";

describe("encrypted uploads", () => {
  it("refuses a manifest with a readable (unencrypted) file", async () => {
    const deps = serviceDeps();
    const plain = { ...evidenceItem("video"), encryption: undefined };
    const result = await prepareSubmission(deps, ALICE, null, submission([plain as never]));
    assert.equal(result.status, 400);
    const wrongSize = evidenceItem("photo", { cipherSize: 123 });
    assert.equal((await prepareSubmission(deps, ALICE, null, submission([wrongSize]))).status, 400);
  });

  it("stores encrypted files as .chv and checks their encrypted size", async () => {
    const deps = serviceDeps();
    const item = evidenceItem("video");
    const request = submission([item]);
    await prepareSubmission(deps, ALICE, null, request);
    const path = `${evidenceFolder(ALICE, request.incidentId)}/${evidenceFileName(item.id, item.mime)}`;
    assert.match(path, /\.chv$/);
    deps.files.set("fileWrongSize1", { filePath: path, size: item.sizeBytes, isPrivateFile: true });
    const rejected = await confirmUpload(deps, ALICE, request.incidentId, { evidenceId: item.id, fileId: "fileWrongSize1" });
    assert.equal(rejected.status, 422);
    deps.files.set("fileRightSize1", { filePath: path, size: item.cipherSize, isPrivateFile: true });
    const ok = await confirmUpload(deps, ALICE, request.incidentId, { evidenceId: item.id, fileId: "fileRightSize1" });
    assert.equal(ok.status, 200);
  });

  it("replaces a stored copy that's no longer the device's file", async () => {
    const deps = serviceDeps();
    const item = evidenceItem("photo");
    const request = submission([item]);
    await submitAndStart(deps, ALICE, request);
    const stored = (await deps.store.listEvidence(request.incidentId))[0];
    assert.equal(stored.uploadStatus, "verified");
    // Re-encrypted on the device (e.g. an original saved before encryption).
    const again = await prepareSubmission(deps, ALICE, null, {
      ...request,
      evidence: [{ ...item, cipherSha256: "f".repeat(64) }],
    });
    assert.equal(again.status, 200);
    assert.deepEqual(deps.deletedFiles, [stored.imagekitFileId]);
    const replaced = (await deps.store.listEvidence(request.incidentId))[0];
    assert.equal(replaced.uploadStatus, "pending");
    assert.equal(replaced.cipherSha256, "f".repeat(64));
  });
});

describe("analysis keys", () => {
  async function uploaded(kinds: ("video" | "photo" | "voice")[] = ["video", "photo"]) {
    const deps = serviceDeps();
    const request = submission(kinds.map((k) => evidenceItem(k)));
    await prepareSubmission(deps, ALICE, null, request);
    for (const item of request.evidence) {
      const fileId = `file${item.id.replace(/-/g, "").slice(0, 16)}`;
      deps.files.set(fileId, {
        filePath: `${evidenceFolder(ALICE, request.incidentId)}/${evidenceFileName(item.id, item.mime)}`,
        size: item.cipherSize,
        isPrivateFile: true,
      });
      await confirmUpload(deps, ALICE, request.incidentId, { evidenceId: item.id, fileId });
    }
    return { deps, request };
  }

  it("needs every file's key, and nothing starts without them", async () => {
    const { deps, request } = await uploaded();
    assert.equal((await startAnalysis(deps, ALICE, request.incidentId, {})).status, 400);
    const partial = startBody(request.evidence.slice(0, 1));
    assert.equal((await startAnalysis(deps, ALICE, request.incidentId, partial)).status, 400);
    const bad = { keys: request.evidence.map((e) => ({ evidenceId: e.id, key: "short" })) };
    assert.equal((await startAnalysis(deps, ALICE, request.incidentId, bad)).status, 400);
    assert.equal(deps.sent.length, 0);
    assert.equal(deps.store.grants.size, 0);
  });

  it("seals keys to the run and never puts them in the queued event", async () => {
    const { deps, request } = await uploaded();
    const started = await startAnalysis(deps, ALICE, request.incidentId, startBody(request.evidence));
    assert.equal(started.status, 202);
    const event = JSON.stringify(deps.sent);
    for (const e of request.evidence) {
      assert.equal(event.includes(toBase64(testDataKey(e.id))), false);
    }
    assert.equal(deps.store.grants.size, request.evidence.length);
    for (const g of deps.store.grants.values()) {
      assert.equal(g.sealedKey.includes(toBase64(testDataKey(request.evidence[0].id))), false);
    }
    // A grant opens only for its own incident, run and file.
    const sealer = grantSealer(TEST_GRANT_KEY);
    const [id] = [...deps.store.grants.keys()];
    const [incidentId, version, evidenceId] = id.split(":");
    const sealed = deps.store.grants.get(id)!.sealedKey;
    const scope = { incidentId, version: Number(version), evidenceId };
    assert.deepEqual(await sealer.open(scope, sealed), testDataKey(evidenceId));
    await assert.rejects(sealer.open({ ...scope, version: 99 }, sealed));
    await assert.rejects(grantSealer(new Uint8Array(32)).open(scope, sealed));
  });

  it("drops the keys when the run can't be queued", async () => {
    const { deps, request } = await uploaded();
    deps.queueDown = true;
    assert.equal((await startAnalysis(deps, ALICE, request.incidentId, startBody(request.evidence))).status, 503);
    assert.equal(deps.store.grants.size, 0);
  });

  it("releases every key when the run ends, ready or failed", async () => {
    for (const fail of [false, true]) {
      const deps = serviceDeps();
      const request = submission([evidenceItem("video")]);
      const version = await submitAndStart(deps, ALICE, request);
      assert.equal(deps.store.grants.size, 1);
      const ai = fakeAi(deps.store, () => (fail ? "not json" : modelAnswer()));
      const result = await runAnalysisPipeline({ userId: ALICE, incidentId: request.incidentId, version }, direct, ai);
      assert.equal(result.outcome, fail ? "failed" : "ready");
      assert.deepEqual(ai.calls.released, [version]);
      assert.equal(deps.store.grants.size, 0);
    }
  });

  it("can't read a file whose key wasn't released for this run", async () => {
    const deps = serviceDeps();
    const request = submission([evidenceItem("video")]);
    const version = await submitAndStart(deps, ALICE, request);
    await deps.store.deleteKeyGrants({ incidentId: request.incidentId });
    const ai = fakeAi(deps.store, () => modelAnswer());
    const result = await runAnalysisPipeline({ userId: ALICE, incidentId: request.incidentId, version }, direct, ai);
    assert.deepEqual(result, { outcome: "failed", failure: "evidence_unavailable" });
    assert.equal(ai.calls.analyze, 0);
  });

  it("forgets expired grants", async () => {
    const { deps, request } = await uploaded(["photo"]);
    await startAnalysis(deps, ALICE, request.incidentId, startBody(request.evidence));
    const removed = await deps.store.deleteKeyGrants({ expiredBefore: "2099-01-01T00:00:00.000Z" });
    assert.equal(removed, 1);
    assert.equal(deps.store.grants.size, 0);
  });
});

describe("vault API", () => {
  const backup: KeyBackup = {
    version: 1,
    kdf: { algorithm: "argon2id", memoryKib: 19456, passes: 2, parallelism: 1, salt: toBase64(new Uint8Array(16)) },
    sealed: toBase64(new Uint8Array(120)),
    keyIds: ["0123456789abcdef"],
  };

  function vault(deps = serviceDeps()) {
    const signed: string[] = [];
    const v: VaultServiceDeps & { signed: string[] } = {
      store: deps.store,
      signed,
      async signedUrl(path) {
        signed.push(path);
        return `https://ik.test/${path}?sig`;
      },
    };
    return { deps, v };
  }

  it("keeps each person's sealed backup apart, and only well-formed ones", async () => {
    const { v } = vault();
    assert.equal((await putBackup(v, ALICE, { backup: { ...backup, kdf: { ...backup.kdf, memoryKib: 1 } } })).status, 400);
    assert.equal((await putBackup(v, ALICE, { backup: { ...backup, sealed: 42 } })).status, 400);
    assert.equal((await putBackup(v, ALICE, { backup })).status, 200);
    assert.deepEqual((await getBackup(v, ALICE)).body, { backup });
    assert.deepEqual((await getBackup(v, MALLORY)).body, { backup: null });
    await deleteBackup(v, ALICE);
    assert.deepEqual((await getBackup(v, ALICE)).body, { backup: null });
  });

  it("tells the person's other devices when the recovery passphrase changes", async () => {
    const { v } = vault();
    const told: { userId: string; exceptToken: string | null }[] = [];
    v.notify = async (request) => void told.push(request);
    await putBackup(v, ALICE, { backup: { ...backup, sealed: 42 } }, "ExpoPushToken[thisdevice00]");
    assert.equal(told.length, 0);
    await putBackup(v, ALICE, { backup }, "ExpoPushToken[thisdevice00]");
    assert.deepEqual(told, [{ userId: ALICE, exceptToken: "ExpoPushToken[thisdevice00]" }]);
    // Saving still works when the notification can't go out.
    v.notify = async () => {
      throw new Error("queue down");
    };
    assert.equal((await putBackup(v, ALICE, { backup })).status, 200);
  });

  it("lists only stored, encrypted files, and links them for their owner only", async () => {
    const { deps, v } = vault();
    const request = submission([evidenceItem("video")]);
    await submitAndStart(deps, ALICE, request);
    const list = (await listRestorable(v, ALICE)).body as { incidents: { id: string; evidence: { id: string; wrappedKey: string }[] }[] };
    assert.equal(list.incidents.length, 1);
    assert.equal(list.incidents[0].evidence[0].wrappedKey, "A".repeat(80));
    assert.deepEqual(((await listRestorable(v, MALLORY)).body as { incidents: unknown[] }).incidents, []);

    const evidenceId = request.evidence[0].id;
    assert.equal((await evidenceDownload(v, MALLORY, request.incidentId, evidenceId)).status, 404);
    const link = await evidenceDownload(v, ALICE, request.incidentId, evidenceId);
    assert.equal(link.status, 200);
    assert.match(v.signed[0], /\.chv$/);
  });
});
