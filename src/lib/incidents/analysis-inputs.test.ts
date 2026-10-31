/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  hasInputChanges,
  inputChanges,
  inputsOf,
  parseInputs,
} from "@/lib/incidents/analysis-inputs";

// "Update report" only when the analysis would see something new.

const incident = {
  description: "  A white van hit my car  ",
  type: "accident" as const,
  location: { city: "Casablanca" },
  media: [{ id: "v1" }, { id: "p1" }],
  voiceNote: { id: "n1" },
};

describe("report update", () => {
  it("sees nothing new when the incident is as it was sent", () => {
    const sent = inputsOf(incident);
    const changes = inputChanges(sent, inputsOf({ ...incident, description: "A white van hit my car" }), []);
    assert.deepEqual(changes, { added: 0, removed: 0, detailsEdited: false });
    assert.equal(hasInputChanges(changes), false);
  });

  it("sees evidence added or removed, and edited details", () => {
    const sent = inputsOf(incident);
    const now = inputsOf({ ...incident, media: [{ id: "v1" }, { id: "p2" }, { id: "p3" }] });
    assert.deepEqual(inputChanges(sent, now, []), { added: 2, removed: 1, detailsEdited: false });
    assert.equal(inputChanges(sent, inputsOf({ ...incident, type: "theft" }), []).detailsEdited, true);
    assert.equal(inputChanges(sent, inputsOf({ ...incident, location: null }), []).detailsEdited, true);
  });

  it("falls back to the report's own evidence list when nothing was recorded", () => {
    const changes = inputChanges(null, inputsOf(incident), ["v1", "p1"]);
    assert.deepEqual(changes, { added: 1, removed: 0, detailsEdited: false });
  });

  it("reads back only a well-formed record", () => {
    assert.deepEqual(parseInputs(JSON.stringify(inputsOf(incident))), inputsOf(incident));
    assert.equal(parseInputs("not json"), null);
    assert.equal(parseInputs(JSON.stringify({ evidence: "x" })), null);
    assert.equal(parseInputs(null), null);
  });
});
