/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { isAllowedPushUrl, PUSH_KINDS, pushUrl } from "@/lib/push/model";
import type { PushTransport, Receipt, Ticket } from "@/server/push/expo";
import type { ExpoMessage } from "@/server/push/messages";
import { buildMessages, pushText } from "@/server/push/messages";
import {
  checkReceipts,
  notifyUser,
  registerPushToken,
  unregisterPushToken,
  type PushDeps,
} from "@/server/push/service";
import { memoryStore } from "@/server/testing/memory-store";

// Push notifications: devices register for their own account only, a
// notification says that something is ready and nothing about the incident,
// a tap opens only screens the app knows, and devices that are gone are
// forgotten.

const ALICE = "user_alice";
const MALLORY = "user_mallory";
const INCIDENT = "11111111-2222-4333-8444-555555555555";
const token = (n: number) => `ExponentPushToken[device${String(n).padStart(6, "0")}]`;

function deps(answer: (m: ExpoMessage, i: number) => Ticket = (_, i) => ({ status: "ok", id: `ticket-${i}` })) {
  const store = memoryStore();
  const sent: ExpoMessage[] = [];
  const receiptAnswers: Record<string, Receipt> = {};
  const transport: PushTransport = {
    async send(messages) {
      sent.push(...messages);
      return messages.map(answer);
    },
    async receipts(ids) {
      return Object.fromEntries(ids.map((id) => [id, receiptAnswers[id] ?? { status: "ok" }]));
    },
  };
  const d: PushDeps = { store, transport, now: () => new Date("2026-10-30T12:00:00.000Z") };
  return { d, store, sent, receiptAnswers };
}

const register = (d: PushDeps, userId: string, n: number, language = "en", platform = "ios") =>
  registerPushToken(d, userId, { token: token(n), platform, language });

describe("push registration", () => {
  it("accepts only an Expo token, a known platform and an app language", async () => {
    const { d, store } = deps();
    for (const body of [
      null,
      { token: "not-a-token", platform: "ios", language: "en" },
      { token: token(1), platform: "web", language: "en" },
      { token: token(1), platform: "ios", language: "de" },
    ]) {
      assert.equal((await registerPushToken(d, ALICE, body)).status, 400);
    }
    assert.equal((await register(d, ALICE, 1, "ary", "android")).status, 200);
    assert.deepEqual(await store.listPushTokens(ALICE), [
      { token: token(1), userId: ALICE, platform: "android", language: "ary" },
    ]);
  });

  it("moves a device to whoever signs in on it, and lets nobody else remove it", async () => {
    const { d, store } = deps();
    await register(d, MALLORY, 1);
    await register(d, ALICE, 1);
    assert.equal((await store.listPushTokens(MALLORY)).length, 0);
    assert.equal((await store.listPushTokens(ALICE)).length, 1);

    assert.equal((await unregisterPushToken(d, MALLORY, { token: token(1) })).status, 204);
    assert.equal((await store.listPushTokens(ALICE)).length, 1);
    await unregisterPushToken(d, ALICE, { token: token(1) });
    assert.equal((await store.listPushTokens(ALICE)).length, 0);
  });
});

describe("sending", () => {
  it("reaches every device of the person, in each device's language", async () => {
    const { d, sent } = deps();
    await register(d, ALICE, 1, "en");
    await register(d, ALICE, 2, "ar");
    await register(d, MALLORY, 3, "fr");
    const result = await notifyUser(d, { userId: ALICE, kind: "report_ready", target: { incidentId: INCIDENT } });
    assert.equal(result.sent, 2);
    assert.deepEqual(sent.map((m) => m.to).sort(), [token(1), token(2)]);
    assert.equal(sent.find((m) => m.to === token(2))!.title, pushText("report_ready", "ar").title);
    assert.equal(sent[0].data.url, `/incident/${INCIDENT}/report`);
  });

  it("leaves out the device that caused it", async () => {
    const { d, sent } = deps();
    await register(d, ALICE, 1);
    await register(d, ALICE, 2);
    await notifyUser(d, { userId: ALICE, kind: "recovery_changed", target: {}, exceptToken: token(1) });
    assert.deepEqual(sent.map((m) => m.to), [token(2)]);
    assert.equal(sent[0].channelId, "security");
  });

  it("does nothing for a person without devices", async () => {
    const { d, sent } = deps();
    assert.deepEqual(await notifyUser(d, { userId: ALICE, kind: "plan_ready", target: { incidentId: INCIDENT } }), {
      sent: 0,
      receipts: {},
      removed: 0,
    });
    assert.equal(sent.length, 0);
  });

  it("forgets a device the push service says is gone, now or in its receipt", async () => {
    const { d, store, receiptAnswers } = deps((m, i) =>
      m.to === token(1)
        ? { status: "error", details: { error: "DeviceNotRegistered" } }
        : { status: "ok", id: `ticket-${i}` },
    );
    await register(d, ALICE, 1);
    await register(d, ALICE, 2);
    await register(d, ALICE, 3);
    const result = await notifyUser(d, { userId: ALICE, kind: "report_ready", target: { incidentId: INCIDENT } });
    assert.equal(result.removed, 1);
    assert.deepEqual((await store.listPushTokens(ALICE)).map((t) => t.token).sort(), [token(2), token(3)]);

    const [gone] = Object.entries(result.receipts).find(([, t]) => t === token(3))!;
    receiptAnswers[gone] = { status: "error", details: { error: "DeviceNotRegistered" } };
    assert.equal(await checkReceipts(d, result.receipts), 1);
    assert.deepEqual((await store.listPushTokens(ALICE)).map((t) => t.token), [token(2)]);
  });

  it("keeps a device after a passing error", async () => {
    const { d, store } = deps(() => ({ status: "error", details: { error: "MessageRateExceeded" } }));
    await register(d, ALICE, 1);
    await notifyUser(d, { userId: ALICE, kind: "report_ready", target: { incidentId: INCIDENT } });
    assert.equal((await store.listPushTokens(ALICE)).length, 1);
  });
});

describe("notification content", () => {
  it("says only that something is ready, in all four languages", () => {
    for (const kind of PUSH_KINDS) {
      for (const language of ["en", "fr", "ar", "ary"] as const) {
        const { title, body } = pushText(kind, language);
        assert.ok(title.length > 0 && body.length > 0, `${kind} ${language}`);
        // Generic text: no placeholders an incident's details could fill.
        assert.equal(/\{\{/.test(title + body), false, `${kind} ${language}`);
      }
    }
    const [message] = buildMessages(
      [{ token: token(1), userId: ALICE, platform: "ios", language: "en" }],
      "document_ready",
      { incidentId: INCIDENT, documentKind: "complaint" },
    );
    assert.deepEqual(Object.keys(message.data).sort(), ["incidentId", "kind", "url"]);
    assert.equal(message.data.url, `/incident/${INCIDENT}/document/complaint`);
  });

  it("opens only the app's own screens", () => {
    for (const kind of PUSH_KINDS) {
      assert.ok(isAllowedPushUrl(pushUrl(kind, { incidentId: INCIDENT, documentKind: "statement" })), kind);
    }
    for (const url of [
      "https://evil.example/report",
      "/incident/../settings",
      `/incident/${INCIDENT}/report?x=1`,
      `/incident/not-a-uuid/report`,
      `/incident/${INCIDENT}/document/secret`,
      "/sign-in",
      42,
      null,
    ]) {
      assert.equal(isAllowedPushUrl(url), false, String(url));
    }
  });
});
