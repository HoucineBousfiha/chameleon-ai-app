import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

import {
  billingAccounts,
  billingEvents,
  creditCharges,
  creditGrants,
  creditLedger,
  trialRedemptions,
  type BillingAccountRow,
  type CreditLedgerRow,
} from "@/server/db/schema";
import type { AppLanguage } from "@/i18n/languages";
import type { Operation as BillingOperation } from "@/lib/billing/model";
import { NO_SUBSCRIPTION, type SubscriptionState } from "@/server/billing/state";

// Billing storage on Postgres. Everything that changes a balance calls the
// SQL functions of drizzle/0013_billing_functions.sql (atomic, per-account
// locked, ledger written alongside); the rest are plain reads and the
// subscription copy. Takes any Postgres: Neon in production, PGlite in tests.

export type Database = PgDatabase<PgQueryResultHKT, typeof import("@/server/db/schema")>;

export type TrialStatus = BillingAccountRow["trialStatus"];
export type Funding = "trial" | "credits";
export type Operation = BillingOperation;

export type StoredAccount = SubscriptionState & {
  userId: string;
  trialStatus: TrialStatus;
  trialIncidentId: string | null;
};

export type Balances = {
  subscription: number;
  subscriptionExpiresAt: string | null;
  topUp: number;
};

export type StoredCharge = {
  id: string;
  userId: string;
  incidentId: string;
  funding: Funding;
  cost: number;
  status: "reserved" | "captured" | "released";
  createdAt: string;
};

export type NewBillingEvent = {
  id: string;
  userId: string | null;
  type: string;
  productId: string | null;
  transactionId: string | null;
  environment: string | null;
  eventAt: string | null;
  payload: Record<string, unknown>;
};

const toIso = (d: Date | null) => (d ? d.toISOString() : null);
const toDate = (s: string | null) => (s ? new Date(s) : null);

export function billingStore(database: () => Database) {
  async function scalar<T>(query: SQL): Promise<T> {
    const result = (await database().execute(query)) as unknown as {
      rows: { r: T }[];
    };
    return result.rows[0].r;
  }

  return {
    async getAccount(userId: string): Promise<StoredAccount> {
      const [row] = await database()
        .select()
        .from(billingAccounts)
        .where(eq(billingAccounts.userId, userId));
      if (!row) {
        return { ...NO_SUBSCRIPTION, userId, trialStatus: "available", trialIncidentId: null };
      }
      return {
        userId,
        trialStatus: row.trialStatus,
        trialIncidentId: row.trialIncidentId,
        plan: row.plan,
        productId: row.productId,
        store: row.store,
        periodStart: toIso(row.periodStart),
        expiresAt: toIso(row.expiresAt),
        graceExpiresAt: toIso(row.graceExpiresAt),
        willRenew: row.willRenew,
        billingIssueAt: toIso(row.billingIssueAt),
        refundedAt: toIso(row.refundedAt),
        isSandbox: row.isSandbox,
        managementUrl: row.managementUrl,
      };
    },

    /** Our copy of the subscription, as RevenueCat reported it. Never the trial. */
    async saveSubscription(userId: string, s: SubscriptionState, at: Date) {
      const values = {
        plan: s.plan,
        productId: s.productId,
        store: s.store,
        periodStart: toDate(s.periodStart),
        expiresAt: toDate(s.expiresAt),
        graceExpiresAt: toDate(s.graceExpiresAt),
        willRenew: s.willRenew,
        billingIssueAt: toDate(s.billingIssueAt),
        refundedAt: toDate(s.refundedAt),
        isSandbox: s.isSandbox,
        managementUrl: s.managementUrl,
        syncedAt: at,
        updatedAt: at,
      };
      await database()
        .insert(billingAccounts)
        .values({ userId, ...values, createdAt: at })
        .onConflictDoUpdate({ target: billingAccounts.userId, set: values });
    },

    /** The app's language, for billing emails. */
    async saveLanguage(userId: string, language: AppLanguage, at: Date) {
      await database()
        .insert(billingAccounts)
        .values({ userId, language, createdAt: at, updatedAt: at })
        .onConflictDoUpdate({
          target: billingAccounts.userId,
          set: { language },
          setWhere: sql`${billingAccounts.language} is distinct from ${language}`,
        });
    },

    async language(userId: string): Promise<AppLanguage | null> {
      const [row] = await database()
        .select({ language: billingAccounts.language })
        .from(billingAccounts)
        .where(eq(billingAccounts.userId, userId));
      return row?.language ?? null;
    },

    /** Adds credits once per id; false if that id was already granted. */
    grant(g: {
      id: string;
      userId: string;
      source: "subscription" | "top_up" | "adjustment";
      amount: number;
      startsAt: string;
      expiresAt: string | null;
      periodKey: string | null;
      productId: string | null;
      transactionId: string | null;
      at: Date;
    }): Promise<boolean> {
      return scalar<boolean>(sql`select credit_grant(${g.id}, ${g.userId}, ${g.source},
        ${g.amount}, ${g.startsAt}::timestamptz, ${g.expiresAt}::timestamptz, ${g.periodKey},
        ${g.productId}, ${g.transactionId}, ${g.at.toISOString()}::timestamptz) as r`);
    },

    authorize(c: {
      chargeId: string;
      userId: string;
      incidentId: string;
      operation: Operation;
      cost: number;
      useTrial: boolean;
      /** Keyed fingerprints of the account's verified addresses. */
      fingerprints: string[];
      at: Date;
    }): Promise<Funding | "insufficient"> {
      return scalar(sql`select billing_authorize(${c.chargeId}, ${c.userId}, ${c.incidentId},
        ${c.operation}, ${c.cost}::integer, ${c.useTrial}, ${JSON.stringify(c.fingerprints)}::jsonb,
        ${c.at.toISOString()}::timestamptz) as r`);
    },

    /**
     * Whether one of these addresses already had its free analysis on
     * another account (or on this one), or is taking it there right now.
     */
    async emailTrialTaken(userId: string, fingerprints: string[]): Promise<boolean> {
      if (fingerprints.length === 0) return false;
      const [row] = await database()
        .select({ fingerprint: trialRedemptions.fingerprint })
        .from(trialRedemptions)
        .where(
          and(
            inArray(trialRedemptions.fingerprint, fingerprints),
            or(
              isNull(trialRedemptions.userId),
              ne(trialRedemptions.userId, userId),
              eq(trialRedemptions.status, "consumed"),
            ),
          ),
        )
        .limit(1);
      return !!row;
    },

    capture(chargeId: string, at: Date): Promise<boolean> {
      return scalar(sql`select credit_capture(${chargeId}, ${at.toISOString()}::timestamptz) as r`);
    },

    release(chargeId: string, reason: string, at: Date): Promise<boolean> {
      return scalar(
        sql`select credit_release(${chargeId}, ${reason}, ${at.toISOString()}::timestamptz) as r`,
      );
    },

    /** Credits removed, or -1 if already revoked or unknown. */
    revoke(grantId: string, reason: string, at: Date): Promise<number> {
      return scalar(
        sql`select credit_revoke(${grantId}, ${reason}, ${at.toISOString()}::timestamptz) as r`,
      );
    },

    expire(userId: string, at: Date): Promise<number> {
      return scalar(sql`select credit_expire(${userId}, ${at.toISOString()}::timestamptz) as r`);
    },

    async balances(userId: string, at: Date): Promise<Balances> {
      const rows = await database()
        .select({
          source: creditGrants.source,
          remaining: creditGrants.remaining,
          expiresAt: creditGrants.expiresAt,
        })
        .from(creditGrants)
        .where(
          and(
            eq(creditGrants.userId, userId),
            isNull(creditGrants.revokedAt),
            gt(creditGrants.remaining, 0),
            or(isNull(creditGrants.expiresAt), gt(creditGrants.expiresAt, at)),
          ),
        );
      const balances: Balances = { subscription: 0, subscriptionExpiresAt: null, topUp: 0 };
      for (const row of rows) {
        if (row.expiresAt) {
          balances.subscription += row.remaining;
          const expires = row.expiresAt.toISOString();
          if (!balances.subscriptionExpiresAt || expires < balances.subscriptionExpiresAt) {
            balances.subscriptionExpiresAt = expires;
          }
        } else {
          balances.topUp += row.remaining;
        }
      }
      return balances;
    },

    /** Subscription grants that can still be spent (to end them early). */
    async liveSubscriptionGrants(userId: string, at: Date): Promise<string[]> {
      const rows = await database()
        .select({ id: creditGrants.id })
        .from(creditGrants)
        .where(
          and(
            eq(creditGrants.userId, userId),
            eq(creditGrants.source, "subscription"),
            isNull(creditGrants.revokedAt),
            gt(creditGrants.remaining, 0),
            gt(creditGrants.expiresAt, at),
          ),
        );
      return rows.map((r) => r.id);
    },

    async grantExists(grantId: string): Promise<boolean> {
      const [row] = await database()
        .select({ id: creditGrants.id })
        .from(creditGrants)
        .where(eq(creditGrants.id, grantId));
      return !!row;
    },

    async getCharge(chargeId: string): Promise<StoredCharge | null> {
      const [row] = await database()
        .select()
        .from(creditCharges)
        .where(eq(creditCharges.id, chargeId));
      return row
        ? {
            id: row.id,
            userId: row.userId,
            incidentId: row.incidentId,
            funding: row.funding,
            cost: row.cost,
            status: row.status,
            createdAt: row.createdAt.toISOString(),
          }
        : null;
    },

    /** Charges made since `since` that weren't given back, oldest first. */
    async spentSince(
      userId: string,
      since: Date,
    ): Promise<{ cost: number; createdAt: string }[]> {
      const rows = await database()
        .select({ cost: creditCharges.cost, createdAt: creditCharges.createdAt })
        .from(creditCharges)
        .where(
          and(
            eq(creditCharges.userId, userId),
            gte(creditCharges.createdAt, since),
            ne(creditCharges.status, "released"),
          ),
        )
        .orderBy(asc(creditCharges.createdAt));
      return rows.map((r) => ({ cost: r.cost, createdAt: r.createdAt.toISOString() }));
    },

    /** Reservations still open since before `before`. */
    async staleCharges(before: Date): Promise<StoredCharge[]> {
      const rows = await database()
        .select()
        .from(creditCharges)
        .where(and(eq(creditCharges.status, "reserved"), lt(creditCharges.createdAt, before)))
        .limit(200);
      return rows.map((row) => ({
        id: row.id,
        userId: row.userId,
        incidentId: row.incidentId,
        funding: row.funding,
        cost: row.cost,
        status: row.status,
        createdAt: row.createdAt.toISOString(),
      }));
    },

    /** Accounts whose grants may need expiring or a new allowance period. */
    async accountsToRefresh(at: Date): Promise<string[]> {
      const recent = new Date(at.getTime() - 40 * 24 * 60 * 60 * 1000);
      const rows = await database()
        .select({ userId: billingAccounts.userId })
        .from(billingAccounts)
        .where(and(isNotNull(billingAccounts.expiresAt), gt(billingAccounts.expiresAt, recent)))
        .limit(5000);
      return rows.map((r) => r.userId);
    },

    async recentLedger(userId: string, limit = 20): Promise<CreditLedgerRow[]> {
      return database()
        .select()
        .from(creditLedger)
        .where(eq(creditLedger.userId, userId))
        .orderBy(desc(creditLedger.id))
        .limit(limit);
    },

    /** The two totals that must always agree (ledger sum, grants remaining). */
    async reconcile(userId: string): Promise<{ ledger: number; grants: number }> {
      const [ledger] = await database()
        .select({ total: sql<number>`coalesce(sum(${creditLedger.amount}), 0)::integer` })
        .from(creditLedger)
        .where(eq(creditLedger.userId, userId));
      const [grants] = await database()
        .select({ total: sql<number>`coalesce(sum(${creditGrants.remaining}), 0)::integer` })
        .from(creditGrants)
        .where(eq(creditGrants.userId, userId));
      return { ledger: Number(ledger.total), grants: Number(grants.total) };
    },

    /** Records a webhook delivery; false if this event id was seen before. */
    async recordEvent(event: NewBillingEvent): Promise<boolean> {
      const rows = await database()
        .insert(billingEvents)
        .values({ ...event, eventAt: toDate(event.eventAt) })
        .onConflictDoNothing()
        .returning({ id: billingEvents.id });
      return rows.length > 0;
    },

    async getEvent(id: string) {
      const [row] = await database().select().from(billingEvents).where(eq(billingEvents.id, id));
      return row ?? null;
    },

    async markEvent(
      id: string,
      status: "processed" | "ignored" | "failed",
      outcome: string,
      at: Date,
    ) {
      await database()
        .update(billingEvents)
        .set({ status, outcome, processedAt: at })
        .where(eq(billingEvents.id, id));
    },

    /**
     * Account deletion: every billing row of this person, except the
     * fingerprints of addresses that already had their free analysis. Those
     * stay, without the account id, so the same address can't get a second
     * one on a new account.
     */
    async deleteUser(userId: string) {
      await database()
        .delete(trialRedemptions)
        .where(and(eq(trialRedemptions.userId, userId), eq(trialRedemptions.status, "reserved")));
      await database()
        .update(trialRedemptions)
        .set({ userId: null, chargeId: null, incidentId: null })
        .where(eq(trialRedemptions.userId, userId));
      await database().delete(creditLedger).where(eq(creditLedger.userId, userId));
      await database().delete(creditCharges).where(eq(creditCharges.userId, userId));
      await database().delete(creditGrants).where(eq(creditGrants.userId, userId));
      await database().delete(billingEvents).where(eq(billingEvents.userId, userId));
      await database().delete(billingAccounts).where(eq(billingAccounts.userId, userId));
    },
  };
}

export type BillingStore = ReturnType<typeof billingStore>;
