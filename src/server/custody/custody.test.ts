/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  cleanDetail,
  GENESIS_HASH,
  nextEntry,
  verifyChain,
  type CustodyEntry,
} from "@/lib/custody/model";
import { appendCustody, webSha256 } from "@/server/custody/log";
import {
  confirmUpload,
  evidenceFileName,
  evidenceFolder,
  prepareSubmission,
} from "@/server/incidents/service";
import {
  evidenceItem,
  serviceDeps,
  submission,
  submitAndStart,
} from "@/server/testing/fixtures";
import { memoryStore } from "@/server/testing/memory-store";

// Chain of custody: every entry is chained to the one before it, so a
// changed, removed or reordered entry shows; and the server records what
// happens to stored files without ever holding their content.

const INCIDENT = "11111111-2222-4333-8444-555555555555";
const ALICE = "user_alice";

async function chain(n: number): Promise<CustodyEntry[]> {
  const entries: CustodyEntry[] = [];
  for (let i = 0; i < n; i++) {
    entries.push(
      await nextEntry(webSha256, entries.at(-1) ?? null, {
        incidentId: INCIDENT,
        evidenceId: null,
        action: i === 0 ? "captured" : "opened",
        at: `2026-10-30T10:0${i}:00.000Z`,
        detail: { step: i },
      }),
    );
  }
  return entries;
}

describe("custody chain", () => {
  it("links every entry to the one before it", async () => {
    const entries = await chain(4);
    assert.equal(entries[0].prevHash, GENESIS_HASH);
    assert.equal(entries[2].prevHash, entries[1].hash);
    assert.equal(await verifyChain(webSha256, entries), null);
  });

  it("shows where an entry was changed, removed or reordered", async () => {
    const entries = await chain(4);
    const edited = entries.map((e) => ({ ...e }));
    edited[1].detail = { step: 99 };
    assert.equal(await verifyChain(webSha256, edited), 1);

    const removed = entries.filter((_, i) => i !== 1);
    assert.equal(await verifyChain(webSha256, removed), 1);

    const swapped = entries.map((e) => ({ ...e }));
    [swapped[1].at, swapped[2].at] = [swapped[2].at, swapped[1].at];
    assert.equal(await verifyChain(webSha256, swapped), 1);
  });

  it("keeps only short values in a record, never content", () => {
    const detail = cleanDetail({
      sha256: "a".repeat(64),
      sizeBytes: 12,
      ok: true,
      blob: { nested: "no" },
      text: "x".repeat(500),
      "bad key!": "dropped",
    });
    assert.deepEqual(Object.keys(detail).sort(), ["ok", "sha256", "sizeBytes", "text"]);
    assert.equal((detail.text as string).length, 128);
  });

  it("chains concurrent writers one after the other, never forking", async () => {
    const store = memoryStore();
    await Promise.all(
      Array.from({ length: 4 }, (_, i) =>
        appendCustody(store, INCIDENT, null, "keys_granted", { i }),
      ),
    );
    const entries = await store.listCustody(INCIDENT);
    assert.deepEqual(entries.map((e) => e.seq), [1, 2, 3, 4]);
    assert.equal(await verifyChain(webSha256, entries), null);
  });
});

describe("server custody log", () => {
  it("records registration, upload checks and keys for one analysis", async () => {
    const deps = serviceDeps();
    const request = submission([evidenceItem("video")]);
    await submitAndStart(deps, ALICE, request);
    const entries = await deps.store.listCustody(request.incidentId);
    assert.deepEqual(
      entries.map((e) => e.action),
      ["registered", "upload_verified", "keys_granted"],
    );
    assert.equal(await verifyChain(webSha256, entries), null);
    // Fingerprints and sizes only: no key, no path, no content.
    const text = JSON.stringify(entries);
    assert.equal(text.includes("/evidence/"), false);
    assert.equal(entries[2].detail.version, 1);
  });

  it("records a rejected upload with its reason", async () => {
    const deps = serviceDeps();
    const item = evidenceItem("photo");
    const request = submission([item]);
    await prepareSubmission(deps, ALICE, null, request);
    deps.files.set("fileWrongSize9", {
      filePath: `${evidenceFolder(ALICE, request.incidentId)}/${evidenceFileName(item.id, item.mime)}`,
      size: 1,
      isPrivateFile: true,
    });
    await confirmUpload(deps, ALICE, request.incidentId, { evidenceId: item.id, fileId: "fileWrongSize9" });
    const last = (await deps.store.listCustody(request.incidentId)).at(-1)!;
    assert.equal(last.action, "upload_rejected");
    assert.equal(last.detail.reason, "wrong_size");
  });

  it("records a replaced copy when the device's file changes", async () => {
    const deps = serviceDeps();
    const item = evidenceItem("photo");
    const request = submission([item]);
    await submitAndStart(deps, ALICE, request);
    await prepareSubmission(deps, ALICE, null, {
      ...request,
      evidence: [{ ...item, cipherSha256: "e".repeat(64) }],
    });
    const actions = (await deps.store.listCustody(request.incidentId)).map((e) => e.action);
    assert.deepEqual(actions.slice(-2), ["replaced", "registered"]);
  });
});
