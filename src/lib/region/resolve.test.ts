/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { resolveRegion } from "@/lib/region/resolve";
import { incidentRegion } from "@/server/analysis/region";

// Which country the emergency numbers (and a new incident) are for: the
// person's own choice first, then where the device is.

const inMorocco = { gps: "MA", timeZone: "Africa/Casablanca", locale: "MA" };

describe("region", () => {
  it("follows the device when nothing was chosen", () => {
    assert.deepEqual(resolveRegion(inMorocco), { country: "MA", source: "gps" });
    assert.deepEqual(resolveRegion({ gps: null, timeZone: "Europe/Paris", locale: "MA" }), {
      country: "FR",
      source: "timeZone",
    });
  });

  it("puts the country chosen by hand before every detected signal", () => {
    assert.deepEqual(resolveRegion({ ...inMorocco, manual: "fr", ip: "MA" }), {
      country: "FR",
      source: "manual",
    });
    // A chosen country counts as a known place for an incident.
    assert.equal(incidentRegion({ ...inMorocco, manual: "ES" }, null).status, "resolved");
  });

  it("ignores a choice that isn't a country", () => {
    for (const manual of ["XX", "", "france", null, undefined]) {
      assert.deepEqual(resolveRegion({ ...inMorocco, manual }), { country: "MA", source: "gps" });
    }
  });
});
