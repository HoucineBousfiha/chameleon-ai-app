/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { estimateInCurrency } from "@/lib/billing/model";
import { createExchangeRates, isCurrencyCode } from "@/server/billing/exchange-rates";

// The estimate next to a store price: which rate it uses, and that a missing
// or stalled source means no estimate instead of a wrong one. No network.

const NOW = Date.parse("2026-11-01T12:00:00.000Z");
const TABLE = { date: "2026-11-01", usd: { usd: 1, mad: 10, eur: 0.9 } };

function source(...responses: (object | null)[]) {
  const calls: string[] = [];
  const impl = (async (url: string) => {
    calls.push(url);
    const body = responses.shift();
    return body ? Response.json(body) : new Response("down", { status: 500 });
  }) as unknown as typeof fetch;
  return { impl, calls };
}

describe("exchange rates", () => {
  it("gives a pair's rate, also across two non-USD currencies", async () => {
    const rate = createExchangeRates(source(TABLE).impl, () => NOW);
    assert.equal((await rate("USD", "MAD"))?.rate, 10);
    assert.equal((await rate("EUR", "MAD"))?.rate, 10 / 0.9);
  });

  it("falls back to the second source", async () => {
    const { impl, calls } = source(null, TABLE);
    assert.equal((await createExchangeRates(impl, () => NOW)("USD", "MAD"))?.rate, 10);
    assert.equal(calls.length, 2);
  });

  it("reads the source once per cache period", async () => {
    const { impl, calls } = source(TABLE, TABLE);
    let now = NOW;
    const rate = createExchangeRates(impl, () => now);
    await rate("USD", "MAD");
    await rate("USD", "EUR");
    assert.equal(calls.length, 1);
    now += 7 * 60 * 60 * 1000;
    await rate("USD", "MAD");
    assert.equal(calls.length, 2);
  });

  it("gives no rate for an unknown currency, a dead source or old data", async () => {
    assert.equal(await createExchangeRates(source(TABLE).impl, () => NOW)("USD", "XXX"), null);
    assert.equal(await createExchangeRates(source(null, null).impl, () => NOW)("USD", "MAD"), null);
    const old = { ...TABLE, date: "2026-10-01" };
    assert.equal(await createExchangeRates(source(old, old).impl, () => NOW)("USD", "MAD"), null);
  });

  it("stops using a cached table once it's too old", async () => {
    let now = NOW;
    const rate = createExchangeRates(source(TABLE, null, null).impl, () => now);
    assert.ok(await rate("USD", "MAD"));
    now += 8 * 24 * 60 * 60 * 1000;
    assert.equal(await rate("USD", "MAD"), null);
  });

  it("only accepts three-letter currency codes", () => {
    assert.equal(isCurrencyCode("MAD"), true);
    for (const bad of ["mad", "MADD", "../", "", null]) assert.equal(isCurrencyCode(bad), false);
  });
});

describe("estimateInCurrency", () => {
  it("rounds amounts of 10 or more, keeps cents below", () => {
    assert.match(estimateInCurrency(1.99, 9.84, "MAD", "en"), /MAD\s20$/);
    assert.match(estimateInCurrency(29.99, 9.84, "MAD", "en"), /MAD\s295$/);
    assert.match(estimateInCurrency(1.99, 0.9, "EUR", "en"), /€1\.79$/);
  });
});
