import { useCallback, useEffect, useState } from "react";

import type { AppLanguage } from "@/i18n/languages";
import { isAppLanguage } from "@/i18n/languages";
import { recordCustody } from "@/lib/custody/device";
import { db } from "@/lib/db/database";
import { requestAnalysis } from "@/lib/incidents/analysis";
import { getIncident, type IncidentDetail } from "@/lib/incidents/repository";
import { currentConnection } from "@/lib/network";
import { wifiOnlyVideo } from "@/lib/upload-preferences";

// Analyses waiting to be sent (PLAN.md sign-in rules: an offline "Analyze"
// is queued and runs when the connection is back; "Wi-Fi only for video"
// holds incidents with a video until Wi-Fi). Kept in the on-device
// database, so a queued request survives closing the app. A failed send
// with a connection is retried a few times with growing waits, then
// dropped (the person is told and can send it again).

export type QueueReason = "offline" | "wifi";

export type PendingAnalysis = {
  incidentId: string;
  language: AppLanguage;
  reason: QueueReason;
  requestedAt: string;
  attempts: number;
  nextAttemptAt: string | null;
  /** AI credits shown when it was asked for; null if the balance wasn't known. */
  expectedCost: number | null;
};

/** Waits after a failed send with a connection: 1, 5, 15, 30 min. */
const BACKOFF_MS = [60_000, 300_000, 900_000, 1_800_000];
export const MAX_ATTEMPTS = BACKOFF_MS.length + 1;

const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

type Row = {
  incident_id: string;
  language: string;
  reason: QueueReason;
  requested_at: string;
  attempts: number;
  next_attempt_at: string | null;
  expected_cost: number | null;
};

const toPending = (r: Row): PendingAnalysis => ({
  incidentId: r.incident_id,
  language: isAppLanguage(r.language) ? r.language : "en",
  reason: r.reason,
  requestedAt: r.requested_at,
  attempts: r.attempts,
  nextAttemptAt: r.next_attempt_at,
  expectedCost: r.expected_cost,
});

export async function listPending(): Promise<PendingAnalysis[]> {
  const rows = await db.getAllAsync<Row>(
    `SELECT incident_id, language, reason, requested_at, attempts, next_attempt_at, expected_cost
       FROM pending_analyses ORDER BY requested_at ASC`,
  );
  return rows.map(toPending);
}

export async function getPending(incidentId: string): Promise<PendingAnalysis | null> {
  const row = await db.getFirstAsync<Row>(
    `SELECT incident_id, language, reason, requested_at, attempts, next_attempt_at, expected_cost
       FROM pending_analyses WHERE incident_id = ?`,
    incidentId,
  );
  return row ? toPending(row) : null;
}

/** Queues (or re-queues) an incident; the first request time is kept. */
export async function queueAnalysis(
  incidentId: string,
  language: AppLanguage,
  reason: QueueReason,
  /** Credits shown when the person asked; undefined keeps what was saved. */
  expectedCost?: number | null,
) {
  const existing = await getPending(incidentId);
  const cost = expectedCost === undefined ? (existing?.expectedCost ?? null) : expectedCost;
  await db.runAsync(
    `INSERT INTO pending_analyses (incident_id, language, reason, requested_at, expected_cost)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (incident_id) DO UPDATE SET language = excluded.language,
       reason = excluded.reason, expected_cost = excluded.expected_cost`,
    incidentId,
    language,
    reason,
    new Date().toISOString(),
    cost,
  );
  if (!existing || existing.reason !== reason) {
    await recordCustody(incidentId, null, "analysis_queued", { reason });
  }
  notify();
}

export async function cancelPending(incidentId: string) {
  await db.runAsync("DELETE FROM pending_analyses WHERE incident_id = ?", incidentId);
  notify();
}

export async function clearAllPending() {
  await db.runAsync("DELETE FROM pending_analyses");
  notify();
}

export function subscribePending(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Why this incident can't be sent right now, or null if it can.
 * `ignoreWifi`: the person chose to send this one on mobile data.
 */
export async function blockReason(
  incident: IncidentDetail,
  ignoreWifi = false,
): Promise<QueueReason | null> {
  const connection = await currentConnection();
  if (!connection.online) return "offline";
  const hasVideo = incident.media.some((m) => m.kind === "video");
  if (!ignoreWifi && hasVideo && wifiOnlyVideo() && connection.type === "cellular") {
    return "wifi";
  }
  return null;
}

export type QueueOutcome =
  | { kind: "sent"; incidentId: string }
  | { kind: "gave-up"; incidentId: string }
  /** No free analysis or credits left: opening the incident says what to do. */
  | { kind: "needs-credits"; incidentId: string };

let running: Promise<QueueOutcome[]> | null = null;

/**
 * Sends whatever can go now. One run at a time; stops at the first
 * "signed out" (everything stays queued until the person signs in).
 */
export function processQueue(getToken: () => Promise<string | null>): Promise<QueueOutcome[]> {
  running ??= (async () => {
    const outcomes: QueueOutcome[] = [];
    try {
      for (const pending of await listPending()) {
        if (pending.nextAttemptAt && Date.parse(pending.nextAttemptAt) > Date.now()) {
          continue;
        }
        const incident = await getIncident(pending.incidentId);
        if (!incident) {
          await cancelPending(pending.incidentId);
          continue;
        }
        const reason = await blockReason(incident);
        if (reason) {
          if (reason !== pending.reason) {
            await queueAnalysis(incident.id, pending.language, reason);
          }
          continue;
        }
        // Never more than the cost shown when it was asked for: a higher
        // one (more evidence added since) stops it, and the person is told.
        const { result, retryAfterS } = await requestAnalysis(
          incident,
          getToken,
          pending.language,
          undefined,
          pending.expectedCost,
        );
        if (result === "requested") {
          await cancelPending(incident.id);
          outcomes.push({ kind: "sent", incidentId: incident.id });
          continue;
        }
        if (result === "signed-out") break;
        if (result === "payment-required" || result === "cost-changed") {
          await cancelPending(incident.id);
          outcomes.push({ kind: "needs-credits", incidentId: incident.id });
          continue;
        }
        // The day's AI ceiling: it waits until it opens, no attempt used.
        if (result === "daily-limit") {
          await db.runAsync(
            `UPDATE pending_analyses SET next_attempt_at = ?, last_error = ?
              WHERE incident_id = ?`,
            new Date(Date.now() + (retryAfterS ?? 3600) * 1000).toISOString(),
            result,
            incident.id,
          );
          notify();
          continue;
        }
        // Lost the connection on the way: waits for it again, no attempt used.
        if (!(await currentConnection()).online) {
          await queueAnalysis(incident.id, pending.language, "offline");
          continue;
        }
        const attempts = pending.attempts + 1;
        if (attempts >= MAX_ATTEMPTS) {
          await cancelPending(incident.id);
          outcomes.push({ kind: "gave-up", incidentId: incident.id });
          continue;
        }
        await db.runAsync(
          `UPDATE pending_analyses SET attempts = ?, next_attempt_at = ?, last_error = ?
            WHERE incident_id = ?`,
          attempts,
          new Date(Date.now() + BACKOFF_MS[attempts - 1]).toISOString(),
          result,
          incident.id,
        );
        notify();
      }
    } finally {
      running = null;
    }
    return outcomes;
  })();
  return running;
}

/** The incident's queued analysis, if any; updates live. */
export function usePendingAnalysis(incidentId: string) {
  const [pending, setPending] = useState<PendingAnalysis | null>(null);
  const load = useCallback(() => {
    void getPending(incidentId).then(setPending, () => setPending(null));
  }, [incidentId]);
  useEffect(() => {
    load();
    return subscribePending(load);
  }, [load]);
  return pending;
}
