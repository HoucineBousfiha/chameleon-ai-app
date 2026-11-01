/// <reference types="node" />
import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

import type { Database } from "@/server/billing/store";
import {
  billingEvents,
  installRegions,
  notifications,
  rateLimits,
} from "@/server/db/schema";
import { RETENTION_DAYS, sweepRetention } from "@/server/retention";
import { testDatabase } from "@/server/testing/pglite";

// Records that would grow forever are deleted past their stated retention,
// and nothing younger is touched.

const NOW = new Date("2026-11-01T03:30:00.000Z");
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000);

let database: Awaited<ReturnType<typeof testDatabase>>;
before(async () => {
  database = await testDatabase();
});
after(async () => {
  await database.close();
});

describe("retention", () => {
  it("deletes only what's past its retention", async () => {
    const db = database.db;
    await db.insert(notifications).values([
      { id: "old", userId: "u", kind: "report_ready", createdAt: daysAgo(RETENTION_DAYS.notifications + 1) },
      { id: "new", userId: "u", kind: "report_ready", createdAt: daysAgo(RETENTION_DAYS.notifications - 1) },
    ]);
    await db.insert(billingEvents).values([
      { id: "old", type: "RENEWAL", payload: {}, createdAt: daysAgo(RETENTION_DAYS.billingEvents + 1) },
      { id: "new", type: "RENEWAL", payload: {}, createdAt: daysAgo(1) },
    ]);
    await db.insert(installRegions).values([
      { installId: "old", countryCode: "MA", source: "timeZone", detectedAt: daysAgo(RETENTION_DAYS.installRegions + 1) },
      { installId: "new", countryCode: "MA", source: "timeZone", detectedAt: daysAgo(10) },
    ]);
    await db.insert(rateLimits).values([
      { key: "old", windowStart: daysAgo(RETENTION_DAYS.rateLimits + 1), count: 3 },
      { key: "new", windowStart: NOW, count: 1 },
    ]);

    const result = await sweepRetention(db as unknown as Database, NOW);
    assert.deepEqual(result, {
      notifications: 1,
      billingEvents: 1,
      installRegions: 1,
      rateLimits: 1,
    });
    assert.deepEqual((await db.select({ id: notifications.id }).from(notifications)).map((r) => r.id), ["new"]);
    assert.deepEqual((await db.select({ id: billingEvents.id }).from(billingEvents)).map((r) => r.id), ["new"]);
    assert.deepEqual((await db.select({ id: installRegions.installId }).from(installRegions)).map((r) => r.id), ["new"]);
    assert.deepEqual((await db.select({ key: rateLimits.key }).from(rateLimits)).map((r) => r.key), ["new"]);

    // Run again: nothing more to delete.
    assert.deepEqual(await sweepRetention(db as unknown as Database, NOW), {
      notifications: 0,
      billingEvents: 0,
      installRegions: 0,
      rateLimits: 0,
    });
  });
});
