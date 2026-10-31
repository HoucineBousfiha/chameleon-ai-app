import { and, eq } from "drizzle-orm";

import { trialIdentity, type TrialIdentity } from "@/server/billing/email-identity";
import { revenueCatApi } from "@/server/billing/revenuecat";
import type { BillingDeps, ChargeRun } from "@/server/billing/service";
import { billingStore, type Database } from "@/server/billing/store";
import { clerk } from "@/server/clerk";
import { db } from "@/server/db/client";
import { fromBase64 } from "@/lib/vault/format";
import { serverEnv } from "@/server/env";
import { analyses, guidancePlans, incidentDocuments } from "@/server/db/schema";

// Billing's real dependencies: Neon and RevenueCat's REST API.

export const liveBillingStore = billingStore(() => db() as unknown as Database);

/**
 * The key email fingerprints are made with. TRIAL_FINGERPRINT_KEY when set
 * (base64, 32 bytes); otherwise derived from EVIDENCE_GRANT_KEY for this
 * one purpose. Changing it forgets which addresses had their free analysis.
 */
let fingerprintKey: Promise<Uint8Array> | null = null;
function trialKey(): Promise<Uint8Array> {
  fingerprintKey ??= (async () => {
    const own = process.env.TRIAL_FINGERPRINT_KEY?.trim();
    if (own) return fromBase64(own);
    const base = await crypto.subtle.importKey(
      "raw",
      fromBase64(serverEnv("EVIDENCE_GRANT_KEY")) as Uint8Array<ArrayBuffer>,
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["sign"],
    );
    const derived = await crypto.subtle.sign(
      "HMAC",
      base,
      new TextEncoder().encode("chameleon:trial-email-fingerprint:v1"),
    );
    return new Uint8Array(derived);
  })();
  return fingerprintKey;
}

/** Status reads may reuse an answer this recent; taking the trial never does. */
const IDENTITY_CACHE_MS = 5 * 60 * 1000;
const identityCache = new Map<string, { at: number; identity: TrialIdentity }>();

/** The account's verified addresses, from Clerk (the source of truth). */
async function liveTrialIdentity(userId: string, fresh: boolean): Promise<TrialIdentity> {
  const cached = identityCache.get(userId);
  if (!fresh && cached && Date.now() - cached.at < IDENTITY_CACHE_MS) return cached.identity;
  const user = await clerk().users.getUser(userId);
  const verified = user.emailAddresses
    .filter((e) => e.verification?.status === "verified")
    .map((e) => e.emailAddress);
  const identity = await trialIdentity(verified, await trialKey());
  if (identityCache.size > 1000) identityCache.clear();
  identityCache.set(userId, { at: Date.now(), identity });
  return identity;
}

export function billingDeps(): BillingDeps {
  return {
    store: liveBillingStore,
    revenuecat: revenueCatApi(),
    identity: { trialIdentity: liveTrialIdentity },
    now: () => new Date(),
  };
}

/**
 * Whether the run behind a charge delivered what it was paid for: the
 * report, the plan, or that generation of the document.
 */
export async function chargeRunStatus(run: ChargeRun): Promise<"completed" | "running" | "other"> {
  if (run.kind === "analysis") {
    const [row] = await db()
      .select({ status: analyses.status })
      .from(analyses)
      .where(and(eq(analyses.incidentId, run.incidentId), eq(analyses.version, run.version)));
    if (row?.status === "completed") return "completed";
    if (row?.status === "queued" || row?.status === "processing") return "running";
    return "other";
  }
  if (run.kind === "guidance") {
    const [row] = await db()
      .select({ status: guidancePlans.status })
      .from(guidancePlans)
      .where(
        and(eq(guidancePlans.incidentId, run.incidentId), eq(guidancePlans.version, run.version)),
      );
    if (row?.status === "ready") return "completed";
    if (row?.status === "queued" || row?.status === "processing") return "running";
    return "other";
  }
  const [row] = await db()
    .select({ status: incidentDocuments.status, generation: incidentDocuments.generation })
    .from(incidentDocuments)
    .where(eq(incidentDocuments.id, `${run.incidentId}:${run.documentKind}`));
  // A later generation replaced it before it was written: not delivered.
  if (!row || row.generation !== run.version) return "other";
  if (row.status === "generating") return "running";
  return row.status === "failed" ? "other" : "completed";
}
