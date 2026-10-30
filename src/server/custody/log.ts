import {
  cleanDetail,
  nextEntry,
  type ServerAction,
  type Sha256,
} from "@/lib/custody/model";
import type { IncidentStore } from "@/server/incidents/store";

// Appends to an incident's server chain of custody. If another writer took
// the next position first, the entry is chained after it instead (a few
// tries). Never fails the action it records.

export const webSha256: Sha256 = async (text) => {
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return [...new Uint8Array(digest)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

const ATTEMPTS = 5;

export async function appendCustody(
  store: Pick<IncidentStore, "lastCustody" | "insertCustody">,
  incidentId: string,
  evidenceId: string | null,
  action: ServerAction,
  detail: Record<string, unknown> = {},
  at: Date = new Date(),
): Promise<boolean> {
  try {
    for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
      const entry = await nextEntry(webSha256, await store.lastCustody(incidentId), {
        incidentId,
        evidenceId,
        action,
        at: at.toISOString(),
        detail: cleanDetail(detail),
      });
      if (await store.insertCustody(entry)) return true;
    }
  } catch {
    // The record is best effort; the action itself already happened.
  }
  return false;
}
