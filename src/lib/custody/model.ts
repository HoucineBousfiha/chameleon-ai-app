// Chain of custody (PLAN.md Phase 6): what happened to each piece of
// evidence, on the device and on the server, in order. Shared by both
// sides (no React Native imports).
//
// Each entry is hashed together with the one before it, per incident and
// per side (device log, server log). Editing, removing or reordering an
// entry breaks every hash after it, so the record shows whether it's
// intact. Entries hold fingerprints, sizes and reasons, never content,
// keys or places.

export const CUSTODY_VERSION = 1;
export const GENESIS_HASH = "0".repeat(64);

/** On the device. */
export const DEVICE_ACTIONS = [
  "captured",
  // Added from the device's photo library (not recorded in the app).
  "imported",
  "compressed",
  "encrypted",
  "opened",
  "copy_saved",
  "uploaded",
  "analysis_queued",
  "analysis_requested",
  "restored",
  "evidence_deleted",
] as const;

/** On the server. */
export const SERVER_ACTIONS = [
  "registered",
  "replaced",
  "upload_verified",
  "upload_rejected",
  "keys_granted",
  "decrypted",
  "integrity_failed",
  "sent_to_ai",
  "ai_copy_deleted",
  "keys_deleted",
  "download_link_issued",
] as const;

export type DeviceAction = (typeof DEVICE_ACTIONS)[number];
export type ServerAction = (typeof SERVER_ACTIONS)[number];
export type CustodyAction = DeviceAction | ServerAction;

export type CustodyDetail = Record<string, string | number | boolean | null>;

export type CustodyEntry = {
  incidentId: string;
  /** 1, 2, 3… per incident and side. */
  seq: number;
  evidenceId: string | null;
  action: CustodyAction;
  at: string;
  detail: CustodyDetail;
  prevHash: string;
  hash: string;
};

/** SHA-256 of a UTF-8 string, as lower-case hex (platform-provided). */
export type Sha256 = (text: string) => Promise<string>;

/** The exact text an entry's hash covers (keys sorted, so stable). */
export function canonical(entry: Omit<CustodyEntry, "hash">): string {
  const detail = Object.keys(entry.detail)
    .sort()
    .map((key) => [key, entry.detail[key]]);
  return JSON.stringify([
    CUSTODY_VERSION,
    entry.incidentId,
    entry.seq,
    entry.evidenceId,
    entry.action,
    entry.at,
    detail,
    entry.prevHash,
  ]);
}

/** The next entry after `previous` (or the first one). */
export async function nextEntry(
  sha256: Sha256,
  previous: Pick<CustodyEntry, "seq" | "hash"> | null,
  entry: Pick<CustodyEntry, "incidentId" | "evidenceId" | "action" | "at" | "detail">,
): Promise<CustodyEntry> {
  const base = {
    ...entry,
    seq: (previous?.seq ?? 0) + 1,
    prevHash: previous?.hash ?? GENESIS_HASH,
  };
  return { ...base, hash: await sha256(canonical(base)) };
}

/**
 * Whether a side's entries (one incident) form an unbroken chain from the
 * first. Returns the first broken position, or null when intact.
 */
export async function verifyChain(
  sha256: Sha256,
  entries: CustodyEntry[],
): Promise<number | null> {
  const ordered = [...entries].sort((a, b) => a.seq - b.seq);
  let prev = GENESIS_HASH;
  for (const [i, entry] of ordered.entries()) {
    if (
      entry.seq !== i + 1 ||
      entry.prevHash !== prev ||
      (await sha256(canonical(entry))) !== entry.hash
    ) {
      return i;
    }
    prev = entry.hash;
  }
  return null;
}

const ALL_ACTIONS: readonly string[] = [...DEVICE_ACTIONS, ...SERVER_ACTIONS];

export function isCustodyEntry(v: unknown): v is CustodyEntry {
  if (typeof v !== "object" || v === null) return false;
  const e = v as Record<string, unknown>;
  return (
    typeof e.incidentId === "string" &&
    typeof e.seq === "number" &&
    (e.evidenceId === null || typeof e.evidenceId === "string") &&
    ALL_ACTIONS.includes(e.action as string) &&
    typeof e.at === "string" &&
    typeof e.detail === "object" &&
    e.detail !== null &&
    typeof e.prevHash === "string" &&
    typeof e.hash === "string"
  );
}

/** What goes in a detail: short, never content. Drops anything else. */
export function cleanDetail(detail: Record<string, unknown>): CustodyDetail {
  const out: CustodyDetail = {};
  for (const [key, value] of Object.entries(detail)) {
    if (!/^[a-zA-Z][a-zA-Z0-9]{0,31}$/.test(key)) continue;
    if (value === null || typeof value === "boolean") out[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "string") out[key] = value.slice(0, 128);
  }
  return out;
}
