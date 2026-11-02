import type { ExchangeRate } from "@/lib/billing/model";

// Daily exchange rates, only for the "≈ 20 MAD" estimate next to a store
// price (docs/monetization.md). Never for what anyone pays: the store sets
// and charges the price. No key, no attribution, public domain; devices only
// ever talk to our server, so the source never sees them.

const SOURCES = [
  "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/usd.min.json",
  "https://latest.currency-api.pages.dev/v1/currencies/usd.min.json",
];
const TIMEOUT_MS = 5_000;
const CACHE_MS = 6 * 60 * 60 * 1000;
/** Older than this, the source has stalled: no estimate beats a wrong one. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

type Table = { asOf: string; usd: Record<string, unknown>; fetchedAt: number };

export const isCurrencyCode = (value: string | null): value is string =>
  !!value && /^[A-Z]{3}$/.test(value);

function perUsd(table: Table, code: string): number | null {
  const value = table.usd[code.toLowerCase()];
  return typeof value === "number" && Number.isFinite(value) && value > 0 ? value : null;
}

export function createExchangeRates(fetchImpl: typeof fetch = fetch, now: () => number = Date.now) {
  let table: Table | null = null;

  async function download(): Promise<Table | null> {
    for (const url of SOURCES) {
      try {
        const response = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
        if (!response.ok) continue;
        const body = (await response.json()) as { date?: unknown; usd?: unknown };
        if (typeof body.date !== "string" || !body.usd || typeof body.usd !== "object") continue;
        if (!(now() - Date.parse(body.date) <= MAX_AGE_MS)) continue;
        return { asOf: body.date, usd: body.usd as Record<string, unknown>, fetchedAt: now() };
      } catch {
        // The next source, or no estimate.
      }
    }
    return null;
  }

  /** The rate for one pair (1 `from` = `rate` `to`), or null if unknown right now. */
  return async function exchangeRate(from: string, to: string): Promise<ExchangeRate | null> {
    if (!table || now() - table.fetchedAt > CACHE_MS) table = (await download()) ?? table;
    if (!table || now() - Date.parse(table.asOf) > MAX_AGE_MS) return null;
    const source = perUsd(table, from);
    const target = perUsd(table, to);
    if (!source || !target) return null;
    return { from, to, rate: target / source, asOf: table.asOf };
  };
}

export const exchangeRate = createExchangeRates();
