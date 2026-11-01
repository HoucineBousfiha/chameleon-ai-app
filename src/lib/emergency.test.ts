/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  defaultEntries,
  REVIEWED_EMERGENCY_NUMBERS,
  RESEARCHED_SERVICES,
} from "@/lib/emergency";

// Morocco's reviewed numbers, as the strip shows them.

describe("Morocco's emergency strip", () => {
  it("shows police, gendarmerie, Protection civile and SAMU, one button each", () => {
    const entries = defaultEntries(REVIEWED_EMERGENCY_NUMBERS.MA);
    assert.deepEqual(
      entries.map((e) => (e.kind === "service" ? [e.label, e.number] : null)),
      [
        ["police", "19"],
        ["gendarmerie", "177"],
        ["rescue", "15"],
        ["medical", "141"],
      ],
    );
  });

  it("never asks the web research for a medical-regulation line", () => {
    assert.equal((RESEARCHED_SERVICES as readonly string[]).includes("medical"), false);
  });
});
