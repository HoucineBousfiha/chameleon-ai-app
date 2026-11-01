/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { compareVersions, isOutdated } from "@/lib/app-version";
import { refuseOutdatedApp } from "@/server/app-version";

// Builds older than MIN_APP_VERSION get "Update the app" instead of
// failing on an API that changed.

const request = (version?: string) =>
  new Request("https://api.test/api/region", {
    headers: version ? { "x-app-version": version } : {},
  });

describe("minimum app version", () => {
  it("compares versions part by part, as numbers", () => {
    assert.equal(compareVersions("1.10.0", "1.9.3"), 1);
    assert.equal(compareVersions("1.0", "1.0.0"), 0);
    assert.equal(compareVersions("0.9.9", "1.0.0"), -1);
    assert.equal(isOutdated("1.0.0", "1.0.1"), true);
    assert.equal(isOutdated("1.0.1", "1.0.1"), false);
    // Unreadable values never lock anyone out.
    assert.equal(isOutdated("dev", "1.0.1"), false);
    assert.equal(isOutdated("1.0.0", "soon"), false);
  });

  it("refuses older builds with a 426, and serves everything else", async () => {
    const refused = refuseOutdatedApp(request("1.0.0"), "1.1.0");
    assert.equal(refused?.status, 426);
    assert.deepEqual(await refused!.json(), {
      error: "update_required",
      minimumVersion: "1.1.0",
    });
    assert.equal(refuseOutdatedApp(request("1.1.0"), "1.1.0"), null);
    // Webhooks, Inngest and the /open page don't say a version.
    assert.equal(refuseOutdatedApp(request(), "1.1.0"), null);
    // Not set: every version is served.
    assert.equal(refuseOutdatedApp(request("0.1.0"), null), null);
  });
});
