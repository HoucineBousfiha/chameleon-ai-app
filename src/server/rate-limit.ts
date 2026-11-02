import { lt, sql } from "drizzle-orm";

import { db } from "@/server/db/client";
import { rateLimits } from "@/server/db/schema";
import { Sentry } from "@/server/sentry";

// Rate limits on the API (PLAN.md Phase 14): a fixed window per key, counted
// in Postgres so every server instance shares it. Keys are hashed, so an IP
// address or account id is never stored. If the counter can't be reached,
// the request goes through: a limit must never take the app down.

export type LimitPolicy = { name: string; max: number; windowS: number };

export const LIMITS = {
  /** Anonymous app events, per install connection. */
  events: { name: "events", max: 120, windowS: 60 },
  /** Region detection, per connection. */
  region: { name: "region", max: 30, windowS: 60 },
  /** Nearby places and place search, per account. */
  places: { name: "places", max: 40, windowS: 10 * 60 },
  /** Starting an analysis (uploads + AI), per account. */
  analysis: { name: "analysis", max: 20, windowS: 60 * 60 },
  /** Asking for a Next steps plan (live research + AI), per account. */
  guidance: { name: "guidance", max: 20, windowS: 60 * 60 },
  /** Asking for a document (written by the AI, or a checklist), per account. */
  documents: { name: "documents", max: 30, windowS: 60 * 60 },
  /** "Download my data", per account. */
  export: { name: "export", max: 10, windowS: 60 * 60 },
  /** The first-launch journey's AI text, per connection (a journey needs one or two). */
  onboardingAi: { name: "onboarding-ai", max: 10, windowS: 60 * 60 },
  /** The same across everyone: bounds what a public AI route can cost. */
  onboardingAiAll: { name: "onboarding-ai-all", max: 3000, windowS: 60 * 60 },
  /** What the plans include, before there's an account, per connection. */
  billingCatalog: { name: "billing-catalog", max: 60, windowS: 60 },
  /** The rate behind a price estimate, before there's an account, per connection. */
  billingExchangeRate: { name: "billing-exchange-rate", max: 60, windowS: 60 },
  /** Refreshing purchases from RevenueCat (after a purchase or restore), per account. */
  billingSync: { name: "billing-sync", max: 30, windowS: 10 * 60 },
} as const satisfies Record<string, LimitPolicy>;

export interface LimitCounter {
  /** Adds one to the key's window and returns the new count. */
  increment(key: string, windowStart: Date): Promise<number>;
}

export type LimitResult = { ok: true } | { ok: false; retryAfterS: number };

async function hash(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest).slice(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function checkLimit(
  counter: LimitCounter,
  policy: LimitPolicy,
  subject: string,
  now: Date = new Date(),
): Promise<LimitResult> {
  const windowMs = policy.windowS * 1000;
  const start = Math.floor(now.getTime() / windowMs) * windowMs;
  const key = `${policy.name}:${await hash(`${policy.name}|${subject}`)}`;
  try {
    const count = await counter.increment(key, new Date(start));
    if (count <= policy.max) return { ok: true };
    return { ok: false, retryAfterS: Math.max(1, Math.ceil((start + windowMs - now.getTime()) / 1000)) };
  } catch (error) {
    Sentry.captureException(error, { tags: { feature: "rate-limit" } });
    return { ok: true };
  }
}

/** Counts in Postgres; now and then drops windows older than a day. */
export const dbCounter: LimitCounter = {
  async increment(key, windowStart) {
    const [row] = await db()
      .insert(rateLimits)
      .values({ key, windowStart, count: 1 })
      .onConflictDoUpdate({
        target: [rateLimits.key, rateLimits.windowStart],
        set: { count: sql`${rateLimits.count} + 1` },
      })
      .returning({ count: rateLimits.count });
    if (Math.random() < 0.01) {
      void db()
        .delete(rateLimits)
        .where(lt(rateLimits.windowStart, new Date(Date.now() - 24 * 60 * 60 * 1000)))
        .catch(() => {});
    }
    return row?.count ?? 1;
  },
};

/** The caller's IP, from whichever host or proxy is in front. */
export function clientIp(headers: Headers): string {
  return (
    headers.get("cf-connecting-ip") ??
    headers.get("x-real-ip") ??
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

/** null when allowed; otherwise the 429 to send back. */
export async function rateLimited(
  policy: LimitPolicy,
  subject: string,
  counter: LimitCounter = dbCounter,
): Promise<Response | null> {
  const result = await checkLimit(counter, policy, subject);
  if (result.ok) return null;
  return Response.json(
    { error: "Too many requests" },
    { status: 429, headers: { "Retry-After": String(result.retryAfterS) } },
  );
}
