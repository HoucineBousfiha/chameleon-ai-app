/// <reference types="node" />
import assert from "node:assert/strict";
import { after, before, beforeEach, describe, it } from "node:test";

import { sql } from "drizzle-orm";

import { mediaOf, reportCost, videoSecondsOf } from "@/lib/billing/model";
import {
  DAILY_CREDIT_CEILING,
  PRICING,
  packOf,
  planInfo,
} from "@/server/billing/config";
import { parseSubscriber, type SubscriberSnapshot } from "@/server/billing/revenuecat";
import {
  authorizeOperation,
  dailyLimitWait,
  getBillingStatus,
  settleOperation,
  sweepBilling,
  syncCustomer,
  type AuthorizeInput,
  type BillingDeps,
} from "@/server/billing/service";
import { addMonths, allowanceWindow, NO_SUBSCRIPTION } from "@/server/billing/state";
import {
  canonicalEmail,
  isDisposable,
  trialIdentity,
} from "@/server/billing/email-identity";
import { billingStore, type Database } from "@/server/billing/store";
import {
  authorized,
  parseEvent,
  processEvent,
  validSignature,
} from "@/server/billing/webhook";
import { startAnalysis } from "@/server/incidents/service";
import { testDatabase } from "@/server/testing/pglite";
import {
  evidenceItem,
  serviceDeps,
  startBody,
  submission,
  submitAndStart,
} from "@/server/testing/fixtures";

const WEEKLY = planInfo("weekly").allowance;
const YEARLY = planInfo("yearly").allowance;
const SMALL = packOf("credits_small")!.credits;

// The billing rules against a real Postgres (PGlite) with the real
// migrations, so the SQL functions that move credits are what's tested.
// RevenueCat is faked: each test says what its records hold.

const ALICE = "user_alice";
const BOB = "user_bob";
const T0 = new Date("2026-11-01T10:00:00.000Z");
const DAY = 24 * 60 * 60 * 1000;

let database: Awaited<ReturnType<typeof testDatabase>>;
before(async () => {
  database = await testDatabase();
});
after(async () => {
  await database.close();
});

type Fake = BillingDeps & {
  clock: { now: Date };
  records: Map<string, SubscriberSnapshot>;
  /** Each account's verified addresses (default: <id>@example.com). */
  emails: Map<string, string[]>;
};

const TRIAL_KEY = new Uint8Array(32).fill(9);

const empty = (): SubscriberSnapshot => ({
  entitlements: {},
  subscriptions: [],
  nonSubscriptions: [],
  managementUrl: null,
});

function deps(): Fake {
  const clock = { now: T0 };
  const records = new Map<string, SubscriberSnapshot>();
  const emails = new Map<string, string[]>();
  return {
    clock,
    records,
    emails,
    identity: {
      trialIdentity: (userId) =>
        trialIdentity(emails.get(userId) ?? [`${userId}@example.com`], TRIAL_KEY),
    },
    store: billingStore(() => database.db as unknown as Database),
    revenuecat: {
      // Keyed by account: one person's purchases never answer for another.
      async subscriber(userId) {
        return records.get(userId) ?? empty();
      },
    },
    now: () => clock.now,
  };
}

beforeEach(async () => {
  await database.db.execute(
    sql`truncate billing_accounts, credit_grants, credit_charges, credit_ledger, billing_events, trial_redemptions`,
  );
});

const iso = (d: Date) => d.toISOString();

/** A RevenueCat record with one active subscription. */
function subscribed(
  productId: "chameleon_weekly" | "chameleon_yearly",
  purchase: Date,
  expires: Date,
  extra: Partial<SubscriberSnapshot["subscriptions"][number]> & {
    grace?: Date;
    entitled?: boolean;
  } = {},
): SubscriberSnapshot {
  const { grace, entitled = true, ...sub } = extra;
  return {
    entitlements: entitled
      ? {
          premium: {
            productId,
            purchaseDate: iso(purchase),
            expiresDate: iso(expires),
            gracePeriodExpiresDate: grace ? iso(grace) : null,
          },
        }
      : {},
    subscriptions: [
      {
        productId,
        purchaseDate: iso(purchase),
        originalPurchaseDate: iso(purchase),
        expiresDate: iso(expires),
        periodType: "normal",
        store: "app_store",
        unsubscribeDetectedAt: null,
        billingIssuesDetectedAt: null,
        gracePeriodExpiresDate: grace ? iso(grace) : null,
        refundedAt: null,
        isSandbox: true,
        ...sub,
      },
    ],
    nonSubscriptions: [],
    managementUrl: "https://apps.apple.com/account/subscriptions",
  };
}

let incidentSeq = 0;
type OpOverrides = Partial<{
  userId: string;
  incidentId: string;
  version: number;
  operation: "analysis" | "update";
  videoSeconds: number;
  photos: number;
  voiceNotes: number;
  expectedCost: number | null;
}>;
/** A report run; 30 s of video unless said otherwise. */
function op({
  videoSeconds = 30,
  photos = 0,
  voiceNotes = 0,
  operation = "analysis",
  ...overrides
}: OpOverrides = {}): AuthorizeInput {
  incidentSeq++;
  return {
    userId: ALICE,
    incidentId: `incident-${incidentSeq}`,
    version: 1,
    expectedCost: null,
    ...overrides,
    operation,
    media: { videoSeconds, photos, voiceNotes },
  };
}

/** What a report of this media costs under the configured pricing. */
const costOf = (videoSeconds: number, kind: "analysis" | "update" = "analysis") =>
  reportCost(PRICING, { videoSeconds, photos: 0, voiceNotes: 0 }, kind).total;

async function balance(d: Fake, userId = ALICE) {
  return (await getBillingStatus(d, userId)).credits;
}

async function consistent(d: Fake, userId = ALICE) {
  const { ledger, grants } = await d.store.reconcile(userId);
  assert.equal(ledger, grants, "ledger sum must equal grants remaining");
}

function webhook(type: string, fields: Record<string, unknown>) {
  const event = parseEvent({
    api_version: "1.0",
    event: { id: crypto.randomUUID(), type, event_timestamp_ms: T0.getTime(), ...fields },
  });
  assert.ok(event);
  return event;
}

describe("free analysis", () => {
  it("gives every account exactly one complete analysis, without any payment", async () => {
    const d = deps();
    assert.equal((await getBillingStatus(d, ALICE)).trial, "available");
    const first = await authorizeOperation(d, op());
    assert.equal(first.kind, "ok");
    assert.equal(first.kind === "ok" && first.funding, "trial");
    assert.equal((await getBillingStatus(d, ALICE)).trial, "in_use");
    assert.ok(first.kind === "ok" && (await settleOperation(d, first.chargeId, { success: true })));

    const status = await getBillingStatus(d, ALICE);
    assert.equal(status.trial, "used");
    // It never turns into a subscription by itself.
    assert.equal(status.subscription, null);
    assert.equal(status.credits.available, 0);

    // Any device of the same account: no second one.
    const second = await authorizeOperation(d, op());
    assert.equal(second.kind, "payment_required");
    assert.equal(
      second.kind === "payment_required" && second.body.reason,
      "subscription_required",
    );
    await consistent(d);
  });

  it("covers a long video too, whatever it would cost in credits", async () => {
    const d = deps();
    const result = await authorizeOperation(d, op({ videoSeconds: 900 }));
    assert.equal(result.kind === "ok" && result.funding, "trial");
    assert.equal(result.kind === "ok" && result.cost, costOf(900));
  });

  it("can't be claimed twice by requests at the same moment", async () => {
    const d = deps();
    const results = await Promise.all([
      authorizeOperation(d, op()),
      authorizeOperation(d, op()),
      authorizeOperation(d, op()),
    ]);
    const trials = results.filter((r) => r.kind === "ok" && r.funding === "trial");
    assert.equal(trials.length, 1);
    assert.equal(results.filter((r) => r.kind === "payment_required").length, 2);
  });

  it("isn't used again by a retried request for the same run", async () => {
    const d = deps();
    const input = op();
    const a = await authorizeOperation(d, input);
    const b = await authorizeOperation(d, input);
    assert.deepEqual(a, b);
    const rows = await d.store.recentLedger(ALICE);
    assert.equal(rows.filter((r) => r.type === "trial_reserve").length, 1);
  });

  it("comes back when the analysis fails", async () => {
    const d = deps();
    const first = await authorizeOperation(d, op());
    assert.ok(first.kind === "ok");
    await settleOperation(d, first.chargeId, { success: false, reason: "ai_unavailable" });
    assert.equal((await getBillingStatus(d, ALICE)).trial, "available");
    // Releasing twice (a retried step) changes nothing.
    assert.equal(
      await settleOperation(d, first.chargeId, { success: false, reason: "ai_unavailable" }),
      false,
    );
    const again = await authorizeOperation(d, op());
    assert.equal(again.kind === "ok" && again.funding, "trial");
  });

  it("follows a stalled run of the same incident to its restart", async () => {
    const d = deps();
    const v1 = await authorizeOperation(d, op({ incidentId: "inc-stalled", version: 1 }));
    const v2 = await authorizeOperation(d, op({ incidentId: "inc-stalled", version: 2 }));
    assert.equal(v2.kind === "ok" && v2.funding, "trial");
    // The old run's release can't give the trial back while v2 holds it.
    assert.ok(v1.kind === "ok");
    await settleOperation(d, v1.chargeId, { success: false, reason: "superseded" });
    assert.equal((await getBillingStatus(d, ALICE)).trial, "in_use");
  });

  it("is never used for a report update, and isn't recreated by a restore", async () => {
    const d = deps();
    const update = await authorizeOperation(d, op({ operation: "update" }));
    assert.equal(update.kind, "payment_required");

    const first = await authorizeOperation(d, op());
    assert.ok(first.kind === "ok");
    await settleOperation(d, first.chargeId, { success: true });
    await syncCustomer(d, ALICE); // e.g. "Restore purchases"
    assert.equal((await getBillingStatus(d, ALICE)).trial, "used");
  });
});

describe("free analysis per email address", () => {
  const CAROL = "user_carol";

  async function useTrial(d: Fake, userId: string) {
    const r = await authorizeOperation(d, op({ userId }));
    assert.ok(r.kind === "ok" && r.funding === "trial", `${userId} should get the free analysis`);
    await settleOperation(d, r.chargeId, { success: true });
  }

  it("reduces an address to the mailbox it reaches", () => {
    assert.equal(canonicalEmail("  J.Doe+promo@GoogleMail.com. "), "jdoe@gmail.com");
    assert.equal(canonicalEmail("j.d.o.e@gmail.com"), "jdoe@gmail.com");
    assert.equal(canonicalEmail("Ana+x@me.com"), "ana@icloud.com");
    assert.equal(canonicalEmail("ana@pm.me"), "ana@proton.me");
    // Dots matter outside Gmail.
    assert.equal(canonicalEmail("a.na@outlook.com"), "a.na@outlook.com");
    // Unicode compatibility forms are folded (fullwidth letters).
    assert.equal(canonicalEmail("ａｎａ@gmail.com"), "ana@gmail.com");
    assert.equal(canonicalEmail("not-an-address"), null);
    assert.equal(canonicalEmail("+tag@gmail.com"), null);
    assert.equal(isDisposable("x@mailinator.com"), true);
    assert.equal(isDisposable("x@eu.yopmail.com"), true);
    assert.equal(isDisposable("x@gmail.com"), false);
  });

  it("stores a keyed fingerprint, never the address", async () => {
    const d = deps();
    d.emails.set(ALICE, ["alice@gmail.com"]);
    await useTrial(d, ALICE);
    const rows = (await database.db.execute(sql`select * from trial_redemptions`)).rows;
    assert.equal(rows.length, 1);
    assert.doesNotMatch(JSON.stringify(rows), /alice@|gmail/);
    const other = await trialIdentity(["alice@gmail.com"], new Uint8Array(32).fill(1));
    assert.notEqual(other.fingerprints[0], (rows[0] as { fingerprint: string }).fingerprint);
  });

  it("isn't given again to a new account with the same address, even disguised", async () => {
    const d = deps();
    d.emails.set(ALICE, ["alice.smith@gmail.com"]);
    await useTrial(d, ALICE);
    d.emails.set(BOB, ["Alice.Smith+again@googlemail.com"]);
    assert.equal((await getBillingStatus(d, BOB)).trial, "used");
    const second = await authorizeOperation(d, op({ userId: BOB }));
    assert.equal(second.kind === "payment_required" && second.body.reason, "subscription_required");
  });

  it("survives deleting the account and signing up again", async () => {
    const d = deps();
    d.emails.set(ALICE, ["alice@example.org"]);
    await useTrial(d, ALICE);
    await d.store.deleteUser(ALICE);
    const left = (await database.db.execute(sql`select user_id, status from trial_redemptions`)).rows;
    assert.deepEqual(left, [{ user_id: null, status: "consumed" }]);

    // Same person, new account (a new Clerk id), same address.
    d.emails.set(CAROL, ["ALICE@example.org"]);
    const again = await authorizeOperation(d, op({ userId: CAROL }));
    assert.equal(again.kind, "payment_required");
  });

  it("counts every verified address of the account", async () => {
    const d = deps();
    d.emails.set(ALICE, ["alice@work.ma"]);
    await useTrial(d, ALICE);
    // A new account that has that address as its second one: no.
    d.emails.set(BOB, ["bob@gmail.com", "alice@work.ma"]);
    assert.equal((await authorizeOperation(d, op({ userId: BOB }))).kind, "payment_required");
    // And the first address of that account is now spent too? No: Bob never
    // got a free analysis, so his own address is still unused elsewhere.
    d.emails.set(CAROL, ["bob@gmail.com"]);
    await useTrial(d, CAROL);
  });

  it("can't be taken by two accounts with the same address at once", async () => {
    const d = deps();
    d.emails.set(ALICE, ["same@gmail.com"]);
    d.emails.set(BOB, ["s.a.m.e@gmail.com"]);
    const results = await Promise.all([
      authorizeOperation(d, op({ userId: ALICE })),
      authorizeOperation(d, op({ userId: BOB })),
    ]);
    assert.equal(results.filter((r) => r.kind === "ok" && r.funding === "trial").length, 1);
  });

  it("is free again for the address when the run that held it fails", async () => {
    const d = deps();
    d.emails.set(ALICE, ["same@gmail.com"]);
    d.emails.set(BOB, ["same@gmail.com"]);
    const held = await authorizeOperation(d, op({ userId: ALICE }));
    assert.ok(held.kind === "ok" && held.funding === "trial");
    // While Alice's run holds it, Bob can't take it.
    assert.equal((await getBillingStatus(d, BOB)).trial, "used");
    await settleOperation(d, held.chargeId, { success: false, reason: "ai_unavailable" });
    assert.equal((await getBillingStatus(d, BOB)).trial, "available");
    await useTrial(d, BOB);
    // Now it's Bob's: Alice's account still has its own, but not this address.
    assert.equal((await authorizeOperation(d, op({ userId: ALICE }))).kind, "payment_required");
  });

  it("isn't offered without a verified address or with a throwaway one", async () => {
    const d = deps();
    d.emails.set(ALICE, []);
    assert.equal((await getBillingStatus(d, ALICE)).trial, "not_eligible");
    assert.equal((await authorizeOperation(d, op())).kind, "payment_required");
    d.emails.set(BOB, ["bob@mailinator.com"]);
    assert.equal((await getBillingStatus(d, BOB)).trial, "not_eligible");
    assert.equal((await authorizeOperation(d, op({ userId: BOB }))).kind, "payment_required");
  });

  it("still follows a stalled run's restart and records the address once it's done", async () => {
    const d = deps();
    d.emails.set(ALICE, ["alice@gmail.com"]);
    const v1 = await authorizeOperation(d, op({ incidentId: "inc-x", version: 1 }));
    const v2 = await authorizeOperation(d, op({ incidentId: "inc-x", version: 2 }));
    assert.ok(v1.kind === "ok" && v2.kind === "ok" && v2.funding === "trial");
    // The restart's request is dropped; the first run delivers its report.
    await settleOperation(d, v2.chargeId, { success: false, reason: "not_started" });
    await settleOperation(d, v1.chargeId, { success: true });
    d.emails.set(BOB, ["alice@gmail.com"]);
    assert.equal((await getBillingStatus(d, BOB)).trial, "used");
  });
});

describe("subscriptions", () => {
  it("weekly: unlocks access and grants its allowance once per billing period", async () => {
    const d = deps();
    d.records.set(ALICE, subscribed("chameleon_weekly", T0, new Date(T0.getTime() + 7 * DAY)));
    await syncCustomer(d, ALICE);
    await syncCustomer(d, ALICE); // a second webhook for the same period
    const status = await getBillingStatus(d, ALICE);
    assert.equal(status.subscription?.plan, "weekly");
    assert.equal(status.subscription?.active, true);
    assert.equal(status.credits.subscription, WEEKLY);
    assert.deepEqual(status.allowance, { amount: WEEKLY, period: "week" });
    assert.equal(status.nextResetAt, iso(new Date(T0.getTime() + 7 * DAY)));

    // Renewal: a new period, 10 new credits; the unused ones expired.
    const renewed = new Date(T0.getTime() + 7 * DAY);
    d.clock.now = new Date(renewed.getTime() + 60_000);
    d.records.set(ALICE, subscribed("chameleon_weekly", renewed, new Date(renewed.getTime() + 7 * DAY)));
    await syncCustomer(d, ALICE);
    await syncCustomer(d, ALICE);
    assert.equal((await balance(d)).subscription, WEEKLY);
    await consistent(d);
  });

  it("yearly: a monthly allowance (never a year at once), each month once", async () => {
    const d = deps();
    const yearEnd = addMonths(T0, 12);
    d.records.set(ALICE, subscribed("chameleon_yearly", T0, yearEnd));
    await syncCustomer(d, ALICE);
    let status = await getBillingStatus(d, ALICE);
    assert.equal(status.credits.subscription, YEARLY);
    assert.deepEqual(status.allowance, { amount: YEARLY, period: "month" });
    assert.equal(status.nextResetAt, iso(addMonths(T0, 1)));

    // Spend some; nothing rolls over into the next month.
    const spend = await authorizeOperation(d, op({ operation: "update" }));
    assert.ok(spend.kind === "ok" && spend.funding === "credits");
    await settleOperation(d, spend.chargeId, { success: true });

    // A month later, no event from the store: the next read grants it.
    d.clock.now = new Date(addMonths(T0, 1).getTime() + 1000);
    await getBillingStatus(d, ALICE);
    status = await getBillingStatus(d, ALICE);
    assert.equal(status.credits.subscription, YEARLY);
    assert.equal(status.nextResetAt, iso(addMonths(T0, 2)));
    const grants = (await d.store.recentLedger(ALICE, 50)).filter((r) => r.type === "grant");
    assert.equal(grants.length, 2);
    await consistent(d);
  });

  it("yearly months are counted from the start date and clamp short months", () => {
    const start = new Date("2026-01-31T09:00:00.000Z");
    assert.equal(iso(addMonths(start, 1)), "2026-02-28T09:00:00.000Z");
    assert.equal(iso(addMonths(start, 2)), "2026-03-31T09:00:00.000Z");
    const s = {
      ...NO_SUBSCRIPTION,
      plan: "yearly" as const,
      productId: "chameleon_yearly",
      periodStart: iso(start),
      expiresAt: iso(addMonths(start, 12)),
      willRenew: true,
    };
    const w = allowanceWindow(ALICE, s, new Date("2026-03-15T00:00:00.000Z"))!;
    assert.equal(w.start, "2026-02-28T09:00:00.000Z");
    assert.equal(w.end, "2026-03-31T09:00:00.000Z");
    // The last month is cut at the end of the paid year; no allowance after.
    const last = allowanceWindow(ALICE, { ...s, willRenew: false }, new Date("2027-01-15T00:00:00.000Z"))!;
    assert.equal(last.end, iso(addMonths(start, 12)));
    assert.equal(last.nextResetAt, null);
    assert.equal(allowanceWindow(ALICE, s, new Date("2027-02-01T00:00:00.000Z")), null);
  });

  it("cancelling keeps access until the period ends, then paid AI stops", async () => {
    const d = deps();
    const end = new Date(T0.getTime() + 7 * DAY);
    d.records.set(
      ALICE,
      subscribed("chameleon_weekly", T0, end, { unsubscribeDetectedAt: iso(T0) }),
    );
    await syncCustomer(d, ALICE);
    let status = await getBillingStatus(d, ALICE);
    assert.equal(status.subscription?.active, true);
    assert.equal(status.subscription?.willRenew, false);
    assert.equal(status.nextResetAt, null);
    assert.equal(status.credits.subscription, WEEKLY);

    d.clock.now = new Date(end.getTime() + 1000);
    d.records.set(ALICE, subscribed("chameleon_weekly", T0, end, { entitled: false }));
    await syncCustomer(d, ALICE);
    status = await getBillingStatus(d, ALICE);
    assert.equal(status.subscription?.active, false);
    assert.equal(status.credits.available, 0);
    await authorizeOperation(d, op()).then((r) => {
      // The free analysis is still there; spend it first.
      assert.ok(r.kind === "ok" && r.funding === "trial");
      return settleOperation(d, r.chargeId, { success: true });
    });
    const blocked = await authorizeOperation(d, op());
    assert.equal(blocked.kind === "payment_required" && blocked.body.reason, "subscription_required");
    await consistent(d);
  });

  it("a billing issue keeps access during the grace period, without new credits", async () => {
    const d = deps();
    const end = new Date(T0.getTime() + 7 * DAY);
    d.records.set(ALICE, subscribed("chameleon_weekly", T0, end));
    await syncCustomer(d, ALICE);
    d.clock.now = new Date(end.getTime() + DAY);
    d.records.set(
      ALICE,
      subscribed("chameleon_weekly", T0, end, {
        billingIssuesDetectedAt: iso(end),
        grace: new Date(end.getTime() + 6 * DAY),
      }),
    );
    await syncCustomer(d, ALICE);
    const status = await getBillingStatus(d, ALICE);
    assert.equal(status.subscription?.active, true);
    assert.equal(status.subscription?.billingIssue, true);
    assert.equal(status.credits.subscription, 0);
    const blocked = await authorizeOperation(d, op({ operation: "update" }));
    assert.equal(blocked.kind === "payment_required" && blocked.body.reason, "insufficient_credits");
  });

  it("a refunded subscription loses the credits it gave", async () => {
    const d = deps();
    const end = new Date(T0.getTime() + 7 * DAY);
    d.records.set(ALICE, subscribed("chameleon_weekly", T0, end));
    await syncCustomer(d, ALICE);
    d.clock.now = new Date(T0.getTime() + DAY);
    d.records.set(
      ALICE,
      subscribed("chameleon_weekly", T0, d.clock.now, { refundedAt: iso(d.clock.now), entitled: false }),
    );
    await syncCustomer(d, ALICE);
    assert.equal((await balance(d)).available, 0);
    await consistent(d);
  });

  it("keeps one account's purchases and credits away from another", async () => {
    const d = deps();
    d.records.set(ALICE, subscribed("chameleon_weekly", T0, new Date(T0.getTime() + 7 * DAY)));
    await syncCustomer(d, ALICE);
    await syncCustomer(d, BOB);
    const bob = await getBillingStatus(d, BOB);
    assert.equal(bob.subscription, null);
    assert.equal(bob.credits.available, 0);
    assert.equal((await balance(d)).available, WEEKLY);
  });
});

describe("credits", () => {
  async function weekly(d: Fake) {
    d.records.set(ALICE, subscribed("chameleon_weekly", T0, new Date(T0.getTime() + 7 * DAY)));
    await syncCustomer(d, ALICE);
    // The free analysis is used first; take it out of the way.
    const trial = await authorizeOperation(d, op());
    assert.ok(trial.kind === "ok" && trial.funding === "trial");
    await settleOperation(d, trial.chargeId, { success: true });
  }

  it("prices a report by what the AI reads: base, video, photos, voice note", async () => {
    const media = (videoSeconds: number, photos = 0, voiceNotes = 0) => ({
      videoSeconds,
      photos,
      voiceNotes,
    });
    // Text only: the base.
    assert.deepEqual(reportCost(PRICING, media(0), "analysis"), {
      base: 2, video: 0, photos: 0, voice: 0, total: 2,
    });
    // 1 per started 30 s of video, all clips together.
    assert.equal(reportCost(PRICING, media(30), "analysis").total, 3);
    assert.equal(reportCost(PRICING, media(31), "analysis").total, 4);
    assert.equal(reportCost(PRICING, media(120), "analysis").total, 6);
    // 1 per started 4 photos; 1 for a voice note.
    assert.equal(reportCost(PRICING, media(0, 1), "analysis").total, 3);
    assert.equal(reportCost(PRICING, media(0, 4), "analysis").total, 3);
    assert.equal(reportCost(PRICING, media(0, 5), "analysis").total, 4);
    assert.equal(reportCost(PRICING, media(0, 0, 1), "analysis").total, 3);
    // The typical incident: a minute of video, 3 photos, a voice note.
    assert.equal(reportCost(PRICING, media(60, 3, 1), "analysis").total, 6);
    // An update reads it all again, with a smaller base.
    assert.equal(reportCost(PRICING, media(60, 3, 1), "update").total, 5);
    assert.deepEqual(
      mediaOf([
        { kind: "video", durationMs: 60_000 },
        { kind: "photo", durationMs: null },
        { kind: "video", durationMs: 59_500 },
        { kind: "voice", durationMs: 30_000 },
      ]),
      { videoSeconds: 120, photos: 1, voiceNotes: 1 },
    );
    assert.equal(
      videoSecondsOf([
        { kind: "video", durationMs: 60_000 },
        { kind: "photo", durationMs: null },
        { kind: "video", durationMs: 59_500 },
      ]),
      120,
    );
  });

  it("charges the configured cost per run", async () => {
    const d = deps();
    await weekly(d);
    const allowance = (await balance(d)).available;
    const standard = await authorizeOperation(d, op());
    assert.equal(standard.kind === "ok" && standard.cost, costOf(30));
    const long = await authorizeOperation(d, op({ videoSeconds: 120 }));
    assert.equal(long.kind === "ok" && long.cost, costOf(120));
    const update = await authorizeOperation(d, op({ operation: "update", videoSeconds: 120 }));
    assert.equal(update.kind === "ok" && update.cost, costOf(120, "update"));
    assert.equal(
      (await balance(d)).available,
      allowance - costOf(30) - costOf(120) - costOf(120, "update"),
    );
    await consistent(d);
  });

  it("charges Next steps and documents as their own features", async () => {
    const d = deps();
    await weekly(d);
    const start = (await balance(d)).available;
    const guidance = (withSources: boolean, version: number) =>
      authorizeOperation(d, {
        userId: ALICE,
        incidentId: "paid-incident",
        version,
        operation: "guidance",
        withSources,
        firstPlan: version === 1,
        expectedCost: null,
      });
    const sourced = await guidance(true, 1);
    assert.ok(sourced.kind === "ok" && sourced.funding === "credits");
    assert.equal(sourced.cost, PRICING.guidance.withSources);
    assert.equal(sourced.chargeId, "guidance:paid-incident:g1");
    const basic = await guidance(false, 2);
    assert.equal(basic.kind === "ok" && basic.cost, PRICING.guidance.basic);
    const doc = await authorizeOperation(d, {
      userId: ALICE,
      incidentId: "paid-incident",
      version: 1,
      operation: "document",
      documentKind: "statement",
      expectedCost: null,
    });
    assert.ok(doc.kind === "ok" && doc.cost === PRICING.document);
    assert.equal(doc.chargeId, "document:paid-incident:statement:g1");
    assert.equal(
      (await balance(d)).available,
      start - PRICING.guidance.withSources - PRICING.guidance.basic - PRICING.document,
    );
    // Their ledger entries say what they paid for.
    const spends = (await getBillingStatus(d, ALICE)).recent.filter((i) => i.type === "spend");
    assert.deepEqual(
      spends.map((i) => i.operation).sort(),
      ["document", "guidance", "guidance"],
    );
    await consistent(d);
  });

  it("gives the free analysis's incident its first Next steps plan free, and only that", async () => {
    const d = deps();
    const trial = await authorizeOperation(d, op({ incidentId: "first" }));
    assert.ok(trial.kind === "ok" && trial.funding === "trial");
    await settleOperation(d, trial.chargeId, { success: true });
    assert.equal((await getBillingStatus(d, ALICE)).freePlanIncidentId, "first");

    const plan = (incidentId: string, firstPlan: boolean) =>
      authorizeOperation(d, {
        userId: ALICE,
        incidentId,
        version: 1,
        operation: "guidance",
        withSources: true,
        firstPlan,
        expectedCost: 0,
      });
    const free = await plan("first", true);
    assert.deepEqual(free, {
      kind: "ok",
      chargeId: "guidance:first:g1",
      funding: "trial",
      cost: 0,
    });
    // A refresh of that plan, or another incident's plan, is paid: without a
    // plan or credits, the paywall.
    const refresh = await plan("first", false);
    assert.equal(refresh.kind, "cost_changed");
    const other = await authorizeOperation(d, {
      userId: ALICE,
      incidentId: "second",
      version: 1,
      operation: "guidance",
      withSources: true,
      firstPlan: true,
      expectedCost: null,
    });
    assert.ok(other.kind === "payment_required" && other.body.reason === "subscription_required");
    await consistent(d);
  });

  it("never charges more than the person was shown", async () => {
    const d = deps();
    await weekly(d);
    const result = await authorizeOperation(d, op({ videoSeconds: 400, expectedCost: costOf(30) }));
    assert.deepEqual(result, { kind: "cost_changed", body: { error: "cost_changed", cost: costOf(400) } });
    assert.equal((await balance(d)).available, WEEKLY);
  });

  it("refuses paid work without enough credits, and says when they come back", async () => {
    const d = deps();
    await weekly(d);
    for (let i = 0; i < Math.floor(WEEKLY / costOf(30)); i++) {
      const r = await authorizeOperation(d, op());
      assert.ok(r.kind === "ok");
      await settleOperation(d, r.chargeId, { success: true });
    }
    const blocked = await authorizeOperation(d, op());
    assert.ok(blocked.kind === "payment_required");
    assert.equal(blocked.body.reason, "insufficient_credits");
    assert.equal(blocked.body.available, WEEKLY % costOf(30));
    assert.equal(blocked.body.nextResetAt, iso(new Date(T0.getTime() + 7 * DAY)));
    await consistent(d);
  });

  it("stops paid AI at the day's ceiling, whatever the balance, and says when it opens", async () => {
    const d = deps();
    await weekly(d);
    await d.store.grant({
      id: "adjustment:alice:big",
      userId: ALICE,
      source: "adjustment",
      amount: DAILY_CREDIT_CEILING * 2,
      startsAt: iso(T0),
      expiresAt: null,
      periodKey: null,
      productId: null,
      transactionId: null,
      at: T0,
    });
    const cost = costOf(120);
    const first = new Date(T0.getTime() + 60_000);
    // The free analysis at T0 counts too: it's the oldest.
    let spent = costOf(30);
    let runs = 0;
    for (; spent + cost <= DAILY_CREDIT_CEILING; runs++) {
      // A minute apart, after the free analysis.
      d.clock.now = new Date(first.getTime() + runs * 60_000);
      const r = await authorizeOperation(d, op({ videoSeconds: 120 }));
      assert.ok(r.kind === "ok", `run ${runs}`);
      await settleOperation(d, r.chargeId, { success: true });
      spent += cost;
    }
    d.clock.now = new Date(first.getTime() + runs * 60_000);
    const blocked = await authorizeOperation(d, op({ videoSeconds: 120 }));
    assert.ok(blocked.kind === "daily_limit");
    // Open again once the oldest charge (the free analysis) is a day old.
    assert.equal(
      blocked.body.retryAfterS,
      Math.ceil((T0.getTime() + DAY - d.clock.now.getTime()) / 1000),
    );
    d.clock.now = new Date(T0.getTime() + DAY + 1000);
    assert.equal((await authorizeOperation(d, op({ videoSeconds: 120 }))).kind, "ok");
    await consistent(d);
  });

  it("counts only what wasn't given back toward the ceiling", () => {
    const now = new Date(T0.getTime() + DAY / 2);
    const at = (h: number) => iso(new Date(T0.getTime() + h * 60 * 60 * 1000));
    assert.equal(dailyLimitWait([], 10, now, 20), null);
    assert.equal(dailyLimitWait([{ cost: 10, createdAt: at(0) }], 10, now, 20), null);
    // 15 + 10 over 20: the first 15 must roll off, 12 h after `now`.
    assert.equal(
      dailyLimitWait([{ cost: 15, createdAt: at(0) }, { cost: 2, createdAt: at(1) }], 10, now, 20),
      12 * 60 * 60,
    );
    assert.equal(dailyLimitWait([], 30, now, 20), DAY / 1000);
  });

  it("gives credits back for a failed run, and never charges a retry twice", async () => {
    const d = deps();
    await weekly(d);
    const input = op();
    const first = await authorizeOperation(d, input);
    const retry = await authorizeOperation(d, input);
    assert.deepEqual(first, retry);
    assert.equal((await balance(d)).available, WEEKLY - costOf(30));
    assert.ok(first.kind === "ok");
    await settleOperation(d, first.chargeId, { success: false, reason: "ai_unavailable" });
    assert.equal((await balance(d)).available, WEEKLY);
    // A late "success" for a released run doesn't take them again.
    assert.equal(await settleOperation(d, first.chargeId, { success: true }), false);
    assert.equal((await balance(d)).available, WEEKLY);
    await consistent(d);
  });

  it("spends subscription credits before bought ones, and bought ones don't expire", async () => {
    const d = deps();
    await weekly(d);
    await processEvent(
      d,
      webhook("NON_RENEWING_PURCHASE", {
        app_user_id: ALICE,
        product_id: "credits_small",
        transaction_id: "txn-small",
        purchased_at_ms: T0.getTime(),
      }),
    );
    let credits = await balance(d);
    assert.equal(credits.subscription, WEEKLY);
    assert.equal(credits.topUp, SMALL);
    const r = await authorizeOperation(d, op({ videoSeconds: 400 }));
    assert.ok(r.kind === "ok");
    credits = await balance(d);
    assert.equal(credits.subscription, WEEKLY - costOf(400));
    assert.equal(credits.topUp, SMALL);

    // Two years on, subscription long gone: the pack is still there.
    d.clock.now = new Date(T0.getTime() + 730 * DAY);
    await sweepBilling(d, async () => "completed");
    credits = await balance(d);
    assert.equal(credits.subscription, 0);
    assert.equal(credits.topUp, SMALL);
    await consistent(d);
  });

  it("settles reservations lost runs left open", async () => {
    const d = deps();
    await weekly(d);
    const done = await authorizeOperation(d, op({ incidentId: "done" }));
    const lost = await authorizeOperation(d, op({ incidentId: "lost" }));
    assert.ok(done.kind === "ok" && lost.kind === "ok");
    d.clock.now = new Date(T0.getTime() + DAY);
    const result = await sweepBilling(d, async (run) =>
      run.incidentId === "done" ? "completed" : "other",
    );
    assert.equal(result.settled, 2);
    assert.equal((await d.store.getCharge(done.chargeId))?.status, "captured");
    assert.equal((await d.store.getCharge(lost.chargeId))?.status, "released");
  });
});

describe("credit packs", () => {
  for (const [product, credits] of [
    ["credits_small", packOf("credits_small")!.credits],
    ["credits_medium", packOf("credits_medium")!.credits],
    ["credits_large", packOf("credits_large")!.credits],
  ] as const) {
    it(`${product} grants ${credits} credits, once per transaction`, async () => {
      const d = deps();
      const event = webhook("NON_RENEWING_PURCHASE", {
        app_user_id: ALICE,
        product_id: product,
        transaction_id: `txn-${product}`,
      });
      assert.deepEqual(await processEvent(d, event), {
        status: "processed",
        outcome: "top_up:granted",
      });
      // RevenueCat retries, or the purchase also shows up in a sync.
      await processEvent(d, event);
      d.records.set(ALICE, {
        ...empty(),
        nonSubscriptions: [
          {
            productId: product,
            id: "rc-1",
            purchaseDate: iso(T0),
            store: "app_store",
            isSandbox: true,
            storeTransactionId: `txn-${product}`,
          },
        ],
      });
      await syncCustomer(d, ALICE);
      assert.equal((await balance(d)).topUp, credits);
      // A pack never makes anyone a subscriber.
      assert.equal((await getBillingStatus(d, ALICE)).subscription, null);
      await consistent(d);
    });
  }

  it("ignores purchases without an account or of unknown products", async () => {
    const d = deps();
    const anonymous = await processEvent(
      d,
      webhook("NON_RENEWING_PURCHASE", {
        app_user_id: "$RCAnonymousID:abc",
        product_id: "credits_large",
        transaction_id: "txn-anon",
      }),
    );
    assert.equal(anonymous.status, "ignored");
    const unknown = await processEvent(
      d,
      webhook("NON_RENEWING_PURCHASE", {
        app_user_id: ALICE,
        product_id: "credits_huge",
        transaction_id: "txn-x",
      }),
    );
    assert.equal(unknown.status, "ignored");
    assert.equal((await balance(d)).available, 0);
  });

  it("a refunded pack loses what's left of it (spent credits stay spent)", async () => {
    const d = deps();
    const purchase = { app_user_id: ALICE, product_id: "credits_small", transaction_id: "txn-r" };
    await processEvent(d, webhook("NON_RENEWING_PURCHASE", purchase));
    // Free analysis first, then two credits from the pack.
    const trial = await authorizeOperation(d, op());
    assert.ok(trial.kind === "ok");
    const spent = await authorizeOperation(d, op({ videoSeconds: 200 }));
    assert.ok(spent.kind === "ok" && spent.cost === costOf(200));
    await settleOperation(d, spent.chargeId, { success: true });

    const refund = webhook("CANCELLATION", { ...purchase, cancel_reason: "CUSTOMER_SUPPORT" });
    assert.deepEqual(await processEvent(d, refund), {
      status: "processed",
      outcome: `top_up_refund:${SMALL - costOf(200)}`,
    });
    assert.deepEqual(await processEvent(d, refund), {
      status: "processed",
      outcome: "top_up_refund:-1",
    });
    assert.equal((await balance(d)).available, 0);
    await consistent(d);
  });

  it("a refund that arrives before its purchase still wins", async () => {
    const d = deps();
    const purchase = { app_user_id: ALICE, product_id: "credits_large", transaction_id: "txn-early" };
    await processEvent(d, webhook("CANCELLATION", { ...purchase, cancel_reason: "CUSTOMER_SUPPORT" }));
    const late = await processEvent(d, webhook("NON_RENEWING_PURCHASE", purchase));
    assert.equal(late.outcome, "top_up:duplicate");
    assert.equal((await balance(d)).available, 0);
    await consistent(d);
  });
});

describe("webhook verification", () => {
  it("accepts only RevenueCat's authorization value", () => {
    assert.equal(authorized("Bearer s3cret", "s3cret"), true);
    assert.equal(authorized("s3cret", "Bearer s3cret"), true);
    assert.equal(authorized("Bearer s3cre", "s3cret"), false);
    assert.equal(authorized(null, "s3cret"), false);
    assert.equal(authorized("anything", ""), false);
  });

  it("checks the HMAC signature and its age", async () => {
    const body = '{"event":{"id":"e1","type":"TEST"}}';
    const t = Math.floor(T0.getTime() / 1000);
    const key = await crypto.subtle.importKey(
      "raw",
      new TextEncoder().encode("whsec"),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const mac = Array.from(
      new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${t}.${body}`))),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
    assert.equal(await validSignature(`t=${t},v1=${mac}`, body, "whsec", T0), true);
    assert.equal(await validSignature(`t=${t},v1=${mac}`, `${body} `, "whsec", T0), false);
    assert.equal(
      await validSignature(`t=${t},v1=${mac}`, body, "whsec", new Date(T0.getTime() + 600_000)),
      false,
    );
  });

  it("reads RevenueCat's customer record", () => {
    const snapshot = parseSubscriber({
      subscriber: {
        entitlements: {
          premium: { product_identifier: "chameleon_yearly", expires_date: "2027-11-01T10:00:00Z" },
        },
        subscriptions: {
          chameleon_yearly: {
            purchase_date: "2026-11-01T10:00:00Z",
            expires_date: "2027-11-01T10:00:00Z",
            store: "play_store",
            is_sandbox: false,
          },
        },
        non_subscriptions: {
          credits_small: [{ id: "x", purchase_date: "2026-11-01T10:00:00Z", store: "play_store" }],
        },
        management_url: "https://play.google.com/store/account/subscriptions",
      },
    });
    assert.equal(snapshot.entitlements.premium.productId, "chameleon_yearly");
    assert.equal(snapshot.subscriptions[0].store, "play_store");
    assert.equal(snapshot.nonSubscriptions[0].storeTransactionId, null);
  });
});

describe("analysis access", () => {
  it("the server refuses an unpaid analysis whatever the app claims", async () => {
    const billing = deps();
    const incidents = serviceDeps();
    incidents.billing = {
      authorize: (input) => authorizeOperation(billing, input),
      async release(chargeId, reason) {
        await settleOperation(billing, chargeId, { success: false, reason });
      },
    };
    // First analysis: free.
    await submitAndStart(incidents, ALICE, submission([evidenceItem("video")]));
    const charges = await billing.store.recentLedger(ALICE);
    assert.ok(charges.some((r) => r.type === "trial_reserve"));

    // Second incident, nothing left: 402 even if the body says it's premium.
    const request = submission([evidenceItem("photo")]);
    await assert.rejects(submitAndStart(incidents, ALICE, request), /start 402/);
    const started = await startAnalysis(incidents, ALICE, request.incidentId, {
      ...startBody(request.evidence),
      isPremium: true,
      credits: 999,
      expectedCost: reportCost(PRICING, { videoSeconds: 0, photos: 1, voiceNotes: 0 }, "analysis").total,
    });
    assert.equal(started.status, 402);
    assert.equal(incidents.sent.length, 1);
  });

  it("an incident that's already running isn't charged again", async () => {
    const incidents = serviceDeps();
    const request = submission([evidenceItem("video")]);
    await submitAndStart(incidents, ALICE, request);
    const again = await startAnalysis(incidents, ALICE, request.incidentId, startBody(request.evidence));
    assert.equal(again.status, 202);
    assert.equal(incidents.authorized.length, 1);
  });

  it("gives the payment back when the queue is down", async () => {
    const incidents = serviceDeps();
    incidents.queueDown = true;
    const request = submission([evidenceItem("video")]);
    await assert.rejects(submitAndStart(incidents, ALICE, request), /start 503/);
    assert.deepEqual(incidents.released.map((r) => r.reason), ["queue_unavailable"]);
  });
});
