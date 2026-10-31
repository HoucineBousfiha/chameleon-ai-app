/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  filterIncidents,
  incidentState,
  NO_FILTERS,
} from "@/lib/incidents/filter";

// The Incidents list: search, status, type, period and order, all on the device.

const now = new Date("2026-10-31T12:00:00.000Z");
const day = (n: number) =>
  new Date(now.getTime() - n * 86_400_000).toISOString();
const items = [
  {
    id: "a",
    type: "accident" as const,
    description: "Taxi rouge au rond-point",
    city: "Casablanca",
    occurredAt: day(1),
    analysisRequestedAt: day(1),
  },
  {
    id: "b",
    type: "theft" as const,
    description: "سرقة الهاتف في المحطة",
    city: "Rabat",
    occurredAt: day(10),
    analysisRequestedAt: null,
  },
  {
    id: "c",
    type: null,
    description: null,
    city: null,
    occurredAt: day(40),
    analysisRequestedAt: day(40),
  },
  {
    id: "d",
    type: "scam" as const,
    description: "Fake seller",
    city: "Fès",
    occurredAt: day(3),
    analysisRequestedAt: day(3),
  },
];
const ctx = {
  server: { a: "ready", c: "failed", d: "processing" } as const,
  waiting: new Set<string>(),
  typeLabel: (t: string) =>
    ({ accident: "Accident", theft: "Vol", scam: "Arnaque" })[t] ?? t,
  now,
};
const ids = (list: { id: string }[]) => list.map((i) => i.id);

describe("incidents list", () => {
  it("knows each incident's state from the device and the server", () => {
    assert.equal(incidentState(items[0], ctx.server, ctx.waiting), "ready");
    assert.equal(incidentState(items[1], ctx.server, ctx.waiting), "draft");
    assert.equal(incidentState(items[2], ctx.server, ctx.waiting), "failed");
    assert.equal(incidentState(items[3], ctx.server, ctx.waiting), "waiting");
    // Queued offline on this device; sent but the server isn't known.
    assert.equal(
      incidentState(items[1], ctx.server, new Set(["b"])),
      "waiting",
    );
    assert.equal(incidentState(items[0], null, ctx.waiting), "sent");
  });

  it("filters by state, type and period, newest first by default", () => {
    assert.deepEqual(ids(filterIncidents(items, NO_FILTERS, ctx)), [
      "a",
      "d",
      "b",
      "c",
    ]);
    assert.deepEqual(
      ids(filterIncidents(items, { ...NO_FILTERS, state: "ready" }, ctx)),
      ["a"],
    );
    assert.deepEqual(
      ids(filterIncidents(items, { ...NO_FILTERS, type: "theft" }, ctx)),
      ["b"],
    );
    assert.deepEqual(
      ids(filterIncidents(items, { ...NO_FILTERS, period: "week" }, ctx)),
      ["a", "d"],
    );
    assert.deepEqual(
      ids(filterIncidents(items, { ...NO_FILTERS, order: "oldest" }, ctx)),
      ["c", "b", "d", "a"],
    );
  });

  it("searches the description, city and type name, ignoring case and accents", () => {
    assert.deepEqual(
      ids(filterIncidents(items, { ...NO_FILTERS, query: "ROND POINT" }, ctx)),
      ["a"],
    );
    assert.deepEqual(
      ids(filterIncidents(items, { ...NO_FILTERS, query: "taxi" }, ctx)),
      ["a"],
    );
    assert.deepEqual(
      ids(filterIncidents(items, { ...NO_FILTERS, query: "fes" }, ctx)),
      ["d"],
    );
    assert.deepEqual(
      ids(filterIncidents(items, { ...NO_FILTERS, query: "arnaque" }, ctx)),
      ["d"],
    );
    assert.deepEqual(
      ids(filterIncidents(items, { ...NO_FILTERS, query: "الهاتف" }, ctx)),
      ["b"],
    );
  });
});
