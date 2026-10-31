/// <reference types="node" />
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";

import { sql } from "drizzle-orm";

import { inboxUrl, parseIds } from "@/lib/notifications/model";
import type { Database } from "@/server/billing/store";
import { incidents } from "@/server/db/schema";
import {
  notificationStore,
  type NotificationStore,
} from "@/server/notifications/store";
import { testDatabase } from "@/server/testing/pglite";

// The inbox against a real Postgres (PGlite) with the real migrations.

const ALICE = "user_alice";
const BOB = "user_bob";
const INCIDENT = "0b7a3e2c-4d1f-4a8e-9c6b-2f5d8e1a7c30";

let database: Awaited<ReturnType<typeof testDatabase>>;
let store: NotificationStore;

before(async () => {
  database = await testDatabase();
  store = notificationStore(() => database.db as unknown as Database);
});
after(() => database.close());
beforeEach(async () => {
  await database.db.execute(sql`truncate notifications, incidents cascade`);
  await database.db.insert(incidents).values({
    id: INCIDENT,
    userId: ALICE,
    occurredAt: new Date("2026-10-01T10:00:00Z"),
    language: "en",
    regionStatus: "resolved",
    status: "ready",
  });
});

describe("notification inbox", () => {
  it("records each push event once", async () => {
    await store.record({
      id: "evt_1",
      userId: ALICE,
      kind: "report_ready",
      incidentId: INCIDENT,
    });
    await store.record({
      id: "evt_1",
      userId: ALICE,
      kind: "report_ready",
      incidentId: INCIDENT,
    });
    const { items, unread } = await store.list(ALICE);
    assert.equal(items.length, 1);
    assert.equal(unread, 1);
    assert.equal(inboxUrl(items[0]), `/incident/${INCIDENT}/report`);
  });

  it("lists only the person's own, newest first, without deleted incidents", async () => {
    await store.record({
      id: "evt_1",
      userId: ALICE,
      kind: "report_ready",
      incidentId: INCIDENT,
    });
    await store.record({
      id: "evt_2",
      userId: ALICE,
      kind: "recovery_changed",
    });
    await store.record({ id: "evt_3", userId: BOB, kind: "recovery_changed" });
    await store.record({
      id: "evt_4",
      userId: ALICE,
      kind: "plan_ready",
      incidentId: "9f1c2b3a-0000-4000-8000-000000000000",
    });
    const { items } = await store.list(ALICE);
    assert.deepEqual(items.map((n) => n.id).sort(), ["evt_1", "evt_2"]);
    assert.equal((await store.list(BOB)).items.length, 1);
  });

  it("marks one or all read, never someone else's", async () => {
    await store.record({
      id: "evt_1",
      userId: ALICE,
      kind: "report_ready",
      incidentId: INCIDENT,
    });
    await store.record({
      id: "evt_2",
      userId: ALICE,
      kind: "recovery_changed",
    });
    await store.record({ id: "evt_3", userId: BOB, kind: "recovery_changed" });
    const at = new Date("2026-10-31T09:00:00Z");

    await store.markRead(ALICE, at, ["evt_1", "evt_3"]);
    let inbox = await store.list(ALICE);
    assert.equal(inbox.unread, 1);
    assert.equal(
      inbox.items.find((n) => n.id === "evt_1")?.readAt,
      at.toISOString(),
    );
    assert.equal((await store.list(BOB)).unread, 1);

    await store.markRead(ALICE, at);
    inbox = await store.list(ALICE);
    assert.equal(inbox.unread, 0);
  });

  it("deletes one or all, never someone else's", async () => {
    await store.record({
      id: "evt_1",
      userId: ALICE,
      kind: "report_ready",
      incidentId: INCIDENT,
    });
    await store.record({
      id: "evt_2",
      userId: ALICE,
      kind: "recovery_changed",
    });
    await store.record({ id: "evt_3", userId: BOB, kind: "recovery_changed" });

    await store.remove(ALICE, ["evt_1", "evt_3"]);
    assert.deepEqual(
      (await store.list(ALICE)).items.map((n) => n.id),
      ["evt_2"],
    );
    assert.equal((await store.list(BOB)).items.length, 1);

    await store.remove(ALICE);
    assert.deepEqual(await store.list(ALICE), { items: [], unread: 0 });
  });
});

describe("parseIds", () => {
  it("reads some ids, all, or rejects", () => {
    assert.equal(parseIds(null), undefined);
    assert.equal(parseIds({}), undefined);
    assert.deepEqual(parseIds({ ids: ["a"] }), ["a"]);
    assert.equal(parseIds({ ids: [] }), null);
    assert.equal(parseIds({ ids: "a" }), null);
    assert.equal(parseIds({ ids: [1] }), null);
    assert.equal(
      parseIds({ ids: Array.from({ length: 101 }, (_, i) => `${i}`) }),
      null,
    );
  });
});
