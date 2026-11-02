/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { currencyForCountry } from "@/lib/billing/country-currency";
import { COUNTRY_CODES } from "@/lib/region/time-zones";

describe("currencyForCountry", () => {
  it("knows the countries people pick", () => {
    assert.equal(currencyForCountry("MA"), "MAD");
    assert.equal(currencyForCountry("DZ"), "DZD");
    assert.equal(currencyForCountry("US"), "USD");
    assert.equal(currencyForCountry("FR"), "EUR");
    assert.equal(currencyForCountry("SN"), "XOF");
  });

  it("covers every country the app knows, except Antarctica", () => {
    const missing = [...COUNTRY_CODES].filter((c) => !currencyForCountry(c));
    assert.deepEqual(missing, ["AQ"]);
  });

  it("gives nothing for an unknown or missing country", () => {
    assert.equal(currencyForCountry("ZZ"), null);
    assert.equal(currencyForCountry(null), null);
  });
});
