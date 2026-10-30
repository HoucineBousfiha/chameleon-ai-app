import { CryptoDigestAlgorithm, digestStringAsync } from "expo-crypto";

import { db } from "@/lib/db/database";
import {
  cleanDetail,
  nextEntry,
  type CustodyEntry,
  type DeviceAction,
  type Sha256,
} from "@/lib/custody/model";
import { Sentry } from "@/lib/sentry";
import { uuid } from "@/lib/uuid";

// The device's chain of custody, in the on-device database next to the
// incident (deleted with it). Writing an entry never fails the action it
// records: a missing entry is reported to Sentry, never in the person's way.

export const deviceSha256: Sha256 = (text) =>
  digestStringAsync(CryptoDigestAlgorithm.SHA256, text);

type Row = {
  incident_id: string;
  seq: number;
  evidence_id: string | null;
  action: DeviceAction;
  at: string;
  detail: string;
  prev_hash: string;
  hash: string;
};

const toEntry = (r: Row): CustodyEntry => ({
  incidentId: r.incident_id,
  seq: r.seq,
  evidenceId: r.evidence_id,
  action: r.action,
  at: r.at,
  detail: JSON.parse(r.detail) as CustodyEntry["detail"],
  prevHash: r.prev_hash,
  hash: r.hash,
});

/** Appends one entry to the incident's chain (in one exclusive transaction). */
export async function recordCustody(
  incidentId: string,
  evidenceId: string | null,
  action: DeviceAction,
  detail: Record<string, unknown> = {},
): Promise<void> {
  try {
    await db.withExclusiveTransactionAsync(async (txn) => {
      const last = await txn.getFirstAsync<{ seq: number; hash: string }>(
        "SELECT seq, hash FROM custody_events WHERE incident_id = ? ORDER BY seq DESC LIMIT 1",
        incidentId,
      );
      const entry = await nextEntry(deviceSha256, last, {
        incidentId,
        evidenceId,
        action,
        at: new Date().toISOString(),
        detail: cleanDetail(detail),
      });
      await txn.runAsync(
        `INSERT INTO custody_events
           (id, incident_id, seq, evidence_id, action, at, detail, prev_hash, hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        uuid(),
        incidentId,
        entry.seq,
        evidenceId,
        action,
        entry.at,
        JSON.stringify(entry.detail),
        entry.prevHash,
        entry.hash,
      );
    });
  } catch (error) {
    Sentry.captureException(error, { tags: { feature: "custody" } });
  }
}

export async function listCustody(incidentId: string): Promise<CustodyEntry[]> {
  const rows = await db.getAllAsync<Row>(
    `SELECT incident_id, seq, evidence_id, action, at, detail, prev_hash, hash
       FROM custody_events WHERE incident_id = ? ORDER BY seq ASC`,
    incidentId,
  );
  return rows.map(toEntry);
}
