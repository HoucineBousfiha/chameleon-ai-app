/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { checkLimit, clientIp, type LimitCounter } from "@/server/rate-limit";

// Rate limits: a fixed window per key, hashed keys, and a counter that
// fails open.

function memoryCounter() {
  const counts = new Map<string, number>();
  const counter: LimitCounter = {
    async increment(key, windowStart) {
      const k = `${key}@${windowStart.toISOString()}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
      return counts.get(k)!;
    },
  };
  return { counter, counts };
}

const policy = { name: "test", max: 3, windowS: 60 };
const at = (s: number) => new Date(Date.UTC(2026, 9, 30, 12, 0, s));

describe("rate limits", () => {
  it("allows up to the limit in a window, then says when to come back", async () => {
    const { counter } = memoryCounter();
    for (let i = 0; i < 3; i++) assert.deepEqual(await checkLimit(counter, policy, "u1", at(10)), { ok: true });
    assert.deepEqual(await checkLimit(counter, policy, "u1", at(15)), { ok: false, retryAfterS: 45 });
    // Someone else, and the next window, start fresh.
    assert.deepEqual(await checkLimit(counter, policy, "u2", at(15)), { ok: true });
    assert.deepEqual(await checkLimit(counter, policy, "u1", at(61)), { ok: true });
  });

  it("never stores the subject itself", async () => {
    const { counter, counts } = memoryCounter();
    await checkLimit(counter, policy, "203.0.113.7", at(0));
    assert.equal([...counts.keys()].some((k) => k.includes("203.0.113.7")), false);
  });

  it("lets requests through when the counter is down", async () => {
    const down: LimitCounter = {
      increment: async () => {
        throw new Error("db down");
      },
    };
    assert.deepEqual(await checkLimit(down, policy, "u1", at(0)), { ok: true });
  });

  it("reads the caller's address behind a proxy", () => {
    assert.equal(clientIp(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" })), "203.0.113.7");
    assert.equal(clientIp(new Headers({ "cf-connecting-ip": "198.51.100.2" })), "198.51.100.2");
    assert.equal(clientIp(new Headers()), "unknown");
  });
});
