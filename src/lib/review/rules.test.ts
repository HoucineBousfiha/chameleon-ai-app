/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { mayAsk } from "@/lib/review/rules";

// The rating prompt: never in the first days, rarely, and not forever.

const DAY = 86_400_000;
const start = Date.UTC(2026, 9, 1);

describe("rating prompt", () => {
  it("waits for a few days of use", () => {
    assert.equal(mayAsk(start + 1 * DAY, start, []), false);
    assert.equal(mayAsk(start + 3 * DAY, start, []), true);
  });

  it("leaves 120 days between asks, and stops after three", () => {
    const first = start + 5 * DAY;
    assert.equal(mayAsk(first + 30 * DAY, start, [first]), false);
    assert.equal(mayAsk(first + 120 * DAY, start, [first]), true);
    assert.equal(
      mayAsk(first + 1000 * DAY, start, [
        first,
        first + 120 * DAY,
        first + 240 * DAY,
      ]),
      false,
    );
  });
});
