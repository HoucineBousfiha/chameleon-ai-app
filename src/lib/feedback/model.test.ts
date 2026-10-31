/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  feedbackParams,
  MAX_MESSAGE,
  REASONS,
  REPORT_TARGETS,
} from "@/lib/feedback/model";

// In-app reports: the reason, the person's own words and ids to find the
// item. Nothing else, and the email only when they asked for a reply.

const base = {
  target: "ai_report" as const,
  reason: "inaccurate" as const,
  message: "  The plate number in the report is wrong.  ",
  email: null,
  refs: {
    incidentId: "11111111-2222-4333-8444-555555555555",
    version: "2",
    placeId: "",
  },
};

describe("in-app reports", () => {
  it("sends the reason, the words typed and the item's ids as tags", () => {
    const params = feedbackParams(base);
    assert.equal(
      params.message,
      "[inaccurate] The plate number in the report is wrong.",
    );
    assert.equal(params.source, "in-app:ai_report");
    assert.deepEqual(params.tags, {
      report_target: "ai_report",
      report_reason: "inaccurate",
      report_incidentId: base.refs.incidentId,
      report_version: "2",
    });
    assert.equal("email" in params, false);
  });

  it("adds the email only when the person wants a reply, and caps the message", () => {
    const params = feedbackParams({
      ...base,
      email: "me@example.com",
      message: "x".repeat(5000),
    });
    assert.equal(params.email, "me@example.com");
    assert.equal(params.message.length, `[inaccurate] `.length + MAX_MESSAGE);
    assert.equal(
      feedbackParams({ ...base, message: "   " }).message,
      "[inaccurate]",
    );
  });

  it("offers a reason list for every kind of report, always with Other", () => {
    for (const target of REPORT_TARGETS) {
      assert.ok(REASONS[target].length >= 3, target);
      assert.ok(
        (REASONS[target] as readonly string[]).includes("other"),
        target,
      );
    }
    // Google Play: AI output can be flagged as offensive.
    for (const target of ["ai_report", "ai_plan", "ai_document"] as const) {
      assert.ok(
        (REASONS[target] as readonly string[]).includes("harmful"),
        target,
      );
    }
  });
});
