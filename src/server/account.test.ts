/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { DISCLAIMER_VERSION } from "@/lib/disclaimer";
import { parseDisclaimerAcceptance } from "@/server/account";

// The disclaimer acceptance copied from the device to the account: only a
// version that exists, at a time that already happened.

const NOW = new Date("2026-10-30T12:00:00.000Z");

describe("disclaimer acceptance", () => {
  it("accepts a real version at a past time", () => {
    const parsed = parseDisclaimerAcceptance(
      { version: DISCLAIMER_VERSION, acceptedAt: "2026-10-01T09:30:00.000Z" },
      NOW,
    );
    assert.deepEqual(parsed, {
      version: DISCLAIMER_VERSION,
      acceptedAt: new Date("2026-10-01T09:30:00.000Z"),
    });
  });

  it("allows a few minutes of clock difference, not more", () => {
    const soon = new Date(NOW.getTime() + 4 * 60 * 1000).toISOString();
    const later = new Date(NOW.getTime() + 60 * 60 * 1000).toISOString();
    assert.ok(parseDisclaimerAcceptance({ version: 1, acceptedAt: soon }, NOW));
    assert.equal(parseDisclaimerAcceptance({ version: 1, acceptedAt: later }, NOW), null);
  });

  it("refuses versions that don't exist and malformed times", () => {
    for (const body of [
      null,
      { version: 0, acceptedAt: "2026-10-01T09:30:00.000Z" },
      { version: DISCLAIMER_VERSION + 1, acceptedAt: "2026-10-01T09:30:00.000Z" },
      { version: 1.5, acceptedAt: "2026-10-01T09:30:00.000Z" },
      { version: "1", acceptedAt: "2026-10-01T09:30:00.000Z" },
      { version: 1, acceptedAt: "yesterday" },
      { version: 1, acceptedAt: "1999-01-01T00:00:00.000Z" },
      { version: 1 },
    ]) {
      assert.equal(parseDisclaimerAcceptance(body, NOW), null, JSON.stringify(body));
    }
  });
});
