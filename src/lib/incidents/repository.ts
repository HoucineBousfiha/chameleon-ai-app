import { Directory, File, Paths } from "expo-file-system";
import { useCallback, useEffect, useState } from "react";

import { ensureMax720p } from "../../../modules/video-compress";
import { recordCustody } from "@/lib/custody/device";
import { db } from "@/lib/db/database";
import {
  ENCRYPTED_EXTENSION,
  ENCRYPTION_SCHEME,
  type EncryptionScheme,
} from "@/lib/vault/format";
import type { RestorableIncident } from "@/lib/vault/restore-model";
import { sealFile, type VaultItem } from "@/lib/vault/vault";
import {
  DESCRIPTION_MAX_LENGTH,
  isDated,
  isEvidenceOrigin,
  isIncidentType,
  isOccurredAtSource,
  type EvidenceKind,
  type EvidenceOrigin,
  type IncidentField,
  type IncidentType,
  type OccurredAtSource,
} from "@/lib/incidents/model";
import { uuid } from "@/lib/uuid";

// Incidents and their evidence, stored on the device: the source of truth.
// Evidence is stored encrypted (src/lib/vault): the camera's file is
// fingerprinted (SHA-256), encrypted into the incident's folder, and deleted
// once its row is written. Rules that keep storage and database in step:
// - a file is encrypted into place before its row is written, and deleted
//   again if the write fails;
// - a file is deleted only after the transaction removing its row commits;
// - anything a crash leaves behind is cleaned by sweepOrphanFiles().

export type { EvidenceKind, EvidenceOrigin, IncidentType, OccurredAtSource };
export type IncidentStatus = "draft";

export type IncidentLocation = {
  latitude: number;
  longitude: number;
  accuracyM: number | null;
  address: string | null;
  city: string | null;
  locatedAt: string;
};

export type IncidentSummary = {
  id: string;
  status: IncidentStatus;
  type: IncidentType | null;
  /** The person's own words, for searching the list on the device. */
  description: string | null;
  city: string | null;
  occurredAt: string;
  updatedAt: string;
  videoCount: number;
  photoCount: number;
  voiceCount: number;
  analysisRequestedAt: string | null;
};

export type Evidence = VaultItem & {
  kind: EvidenceKind;
  mime: string;
  sizeBytes: number;
  durationMs: number | null;
  width: number | null;
  height: number | null;
  hasAudio: boolean | null;
  /** Voice notes: normalised levels (0–1) for drawing the waveform. */
  waveform: number[] | null;
  /** The original's fingerprint, taken at capture. */
  sha256: string;
  /** Recorded in the app or added from the library (what capturedAt means). */
  origin: EvidenceOrigin;
  /** The stored (encrypted) file: what's uploaded. Null before migration. */
  cipherSha256: string | null;
  cipherSize: number | null;
  capturedAt: string;
};

export type IncidentDetail = {
  id: string;
  status: IncidentStatus;
  type: IncidentType | null;
  description: string | null;
  location: IncidentLocation | null;
  occurredAt: string;
  /** Taken from the evidence, or set by the person. */
  occurredAtSource: OccurredAtSource;
  updatedAt: string;
  revision: number;
  analysisRequestedAt: string | null;
  /** Videos and photos, oldest first. */
  media: Evidence[];
  voiceNote: Evidence | null;
};

export type Capture = {
  /** Temporary file from the camera or recorder (cache directory). */
  uri: string;
  kind: EvidenceKind;
  /** Library files: the time stored in the file, or when it was added. */
  capturedAt: Date;
  /** Default camera. */
  origin?: EvidenceOrigin;
  durationMs?: number | null;
  width?: number | null;
  height?: number | null;
  /** Video only: false when recorded without microphone access. */
  hasAudio?: boolean | null;
  waveform?: number[] | null;
  /** Refuse a file larger than this once reduced (EvidenceTooLargeError). */
  maxBytes?: number;
};

/** The file is larger than Capture.maxBytes, even after reducing it. */
export class EvidenceTooLargeError extends Error {
  constructor() {
    super("Evidence too large");
    this.name = "EvidenceTooLargeError";
  }
}

export type SavedEvidence = {
  incidentId: string;
  evidenceId: string;
  isNewIncident: boolean;
  sizeBytes: number;
  sha256: string;
  /** A voice note replaces the previous one; its id, if there was one. */
  replacedEvidenceId: string | null;
  /** The saved evidence, to open it (e.g. its thumbnail). */
  item: VaultItem;
};

const ROOT = "incidents";
// Younger files may belong to a save still in progress: never sweep them.
const ORPHAN_MIN_AGE_MS = 10 * 60 * 1000;

const MIME: Record<string, string> = {
  mov: "video/quicktime",
  mp4: "video/mp4",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  heic: "image/heic",
  heif: "image/heif",
  png: "image/png",
  webp: "image/webp",
  m4a: "audio/mp4",
  aac: "audio/aac",
  "3gp": "audio/3gpp",
};

function evidenceDir(incidentId: string) {
  return new Directory(Paths.document, ROOT, incidentId);
}

function deleteFileQuietly(path: string) {
  try {
    const file = new File(Paths.document, path);
    if (file.exists) file.delete();
  } catch {
    // Left for sweepOrphanFiles().
  }
}

// --- change notifications, so screens refresh after any write --------------

const listeners = new Set<() => void>();
function notify() {
  listeners.forEach((listener) => listener());
}

/** `value` is undefined until the first result arrives. */
function useLiveQuery<T>(query: () => Promise<T>) {
  const [value, setValue] = useState<T | undefined>(undefined);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const run = () => {
      query().then(
        (result) => alive && (setValue(result), setFailed(false)),
        () => alive && setFailed(true),
      );
    };
    run();
    listeners.add(run);
    return () => {
      alive = false;
      listeners.delete(run);
    };
  }, [query]);

  return { value, failed };
}

// --- writes ----------------------------------------------------------------

/**
 * Saves one capture as evidence. With `incidentId` null, a new draft is
 * created for it (the first capture of a recording session). A voice note
 * replaces the incident's previous one.
 */
export async function saveCapture(
  incidentId: string | null,
  capture: Capture,
): Promise<SavedEvidence> {
  const isNewIncident = incidentId === null;
  const id = incidentId ?? uuid();
  const origin = capture.origin ?? "camera";
  const evidenceId = uuid();

  let source = new File(capture.uri);
  const raw = { sha256: await source.digest("SHA-256"), sizeBytes: source.size };
  let meta = {
    durationMs: capture.durationMs ?? null,
    width: capture.width ?? null,
    height: capture.height ?? null,
    hasAudio: capture.hasAudio ?? null,
  };
  // Evidence videos are kept at 720p (iOS re-encodes anything larger; the
  // camera asks for 720p already). If that fails, the original is kept.
  let compressed: { width: number; height: number } | null = null;
  if (capture.kind === "video") {
    const out = new File(Paths.cache, `${evidenceId}-720p.mp4`);
    try {
      const result = await ensureMax720p(source.uri, out.uri);
      if (result.compressed && out.exists) {
        compressed = { width: result.width, height: result.height };
        meta = {
          durationMs: result.durationMs,
          width: result.width,
          height: result.height,
          hasAudio: result.hasAudio,
        };
        deleteQuietly(source);
        source = out;
      }
    } catch {
      deleteQuietly(out);
    }
  }
  if (capture.maxBytes != null && source.size > capture.maxBytes) {
    deleteQuietly(source);
    throw new EvidenceTooLargeError();
  }
  const extension = (source.extension.replace(".", "") || "bin").toLowerCase();
  const mime = MIME[extension] ?? "application/octet-stream";
  const dir = evidenceDir(id);
  dir.create({ intermediates: true, idempotent: true });
  const path = `${ROOT}/${id}/${evidenceId}.${ENCRYPTED_EXTENSION}`;
  const target = new File(Paths.document, path);

  let replaced: { id: string; path: string } | null = null;
  try {
    const sealed = await sealFile(source, target, evidenceId);
    const now = new Date().toISOString();
    const capturedAt = capture.capturedAt.toISOString();

    await db.withExclusiveTransactionAsync(async (txn) => {
      if (isNewIncident) {
        await txn.runAsync(
          `INSERT INTO incidents (id, status, occurred_at, created_at, updated_at)
           VALUES (?, 'draft', ?, ?, ?)`,
          id,
          capturedAt,
          now,
          now,
        );
      } else {
        // A dated file from the library can be older than the incident's
        // start: the incident then started when it was taken. A time the
        // person set stays theirs.
        const result = await txn.runAsync(
          `UPDATE incidents
              SET updated_at = ?, revision = revision + 1,
                  occurred_at = CASE
                    WHEN ? AND ? < occurred_at AND occurred_at_source = 'evidence' THEN ?
                    ELSE occurred_at END
            WHERE id = ?`,
          now,
          origin === "library" ? 1 : 0,
          capturedAt,
          capturedAt,
          id,
        );
        if (result.changes === 0) throw new Error(`Incident ${id} not found`);
      }
      if (capture.kind === "voice") {
        replaced = await txn.getFirstAsync<{ id: string; path: string }>(
          "SELECT id, path FROM evidence_items WHERE incident_id = ? AND kind = 'voice'",
          id,
        );
        if (replaced) {
          await txn.runAsync(
            "DELETE FROM evidence_items WHERE id = ?",
            replaced.id,
          );
        }
      }
      await txn.runAsync(
        `INSERT INTO evidence_items
           (id, incident_id, kind, path, mime, size_bytes, duration_ms, width,
            height, has_audio, waveform, sha256, captured_at, encryption,
            key_id, wrapped_key, cipher_sha256, cipher_size, origin)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        evidenceId,
        id,
        capture.kind,
        path,
        mime,
        sealed.sizeBytes,
        meta.durationMs == null ? null : Math.round(meta.durationMs),
        meta.width,
        meta.height,
        meta.hasAudio == null ? null : meta.hasAudio ? 1 : 0,
        capture.waveform ? JSON.stringify(capture.waveform) : null,
        sealed.sha256,
        capturedAt,
        sealed.encryption,
        sealed.keyId,
        sealed.wrappedKey,
        sealed.cipherSha256,
        sealed.cipherSize,
        origin,
      );
    });

    // The readable original goes as soon as the encrypted copy is recorded.
    deleteQuietly(source);
    const old = replaced as { id: string; path: string } | null;
    if (old) {
      deleteFileQuietly(old.path);
      await recordCustody(id, old.id, "evidence_deleted", { reason: "replaced" });
    }
    // Added from the library: the first entry says so, with the time the
    // file gives (or that it gave none), never "recorded".
    await recordCustody(
      id,
      evidenceId,
      origin === "camera" ? "captured" : "imported",
      {
        kind: capture.kind,
        sha256: raw.sha256,
        sizeBytes: raw.sizeBytes,
        width: capture.width ?? null,
        height: capture.height ?? null,
        ...(origin === "camera"
          ? {}
          : { source: "library", takenAt: isDated(origin) ? capturedAt : null }),
      },
    );
    if (compressed) {
      await recordCustody(id, evidenceId, "compressed", {
        width: compressed.width,
        height: compressed.height,
        sha256: sealed.sha256,
        sizeBytes: sealed.sizeBytes,
      });
    }
    await recordCustody(id, evidenceId, "encrypted", {
      scheme: sealed.encryption,
      cipherSha256: sealed.cipherSha256,
      cipherSize: sealed.cipherSize,
      keyId: sealed.keyId,
    });
    notify();
    return {
      incidentId: id,
      evidenceId,
      isNewIncident,
      sizeBytes: sealed.sizeBytes,
      sha256: sealed.sha256,
      replacedEvidenceId: old?.id ?? null,
      item: {
        id: evidenceId,
        uri: target.uri,
        mime,
        encryption: sealed.encryption,
        keyId: sealed.keyId,
        wrappedKey: sealed.wrappedKey,
      },
    };
  } catch (error) {
    // Never keep a file the database doesn't know about, nor a readable
    // capture in the cache.
    deleteQuietly(target);
    deleteQuietly(source);
    if (isNewIncident && dir.exists && dir.list().length === 0) dir.delete();
    throw error;
  }
}

/** Removes a capture's temporary file that won't be saved. */
export function discardCapture(capture: Capture) {
  deleteQuietly(new File(capture.uri));
}

function deleteQuietly(file: File) {
  try {
    if (file.exists) file.delete();
  } catch {
    // Cache files are cleared by the system; documents by sweepOrphanFiles().
  }
}

/**
 * Encrypts evidence saved before encryption existed, one file at a time:
 * the encrypted copy is written, its row switched to it in one
 * transaction, then the readable original is deleted. Safe to interrupt at
 * any point (a stray encrypted copy is swept as an orphan). Returns how
 * many files were encrypted.
 */
export async function encryptLegacyEvidence(): Promise<number> {
  const rows = await db.getAllAsync<{ id: string; incident_id: string; path: string }>(
    "SELECT id, incident_id, path FROM evidence_items WHERE encryption IS NULL",
  );
  let done = 0;
  for (const row of rows) {
    const source = new File(Paths.document, row.path);
    if (!source.exists) continue;
    const path = `${ROOT}/${row.incident_id}/${row.id}.${ENCRYPTED_EXTENSION}`;
    const target = new File(Paths.document, path);
    try {
      const sealed = await sealFile(source, target, row.id);
      const result = await db.runAsync(
        `UPDATE evidence_items
            SET path = ?, encryption = ?, key_id = ?, wrapped_key = ?,
                cipher_sha256 = ?, cipher_size = ?
          WHERE id = ? AND encryption IS NULL`,
        path,
        sealed.encryption,
        sealed.keyId,
        sealed.wrappedKey,
        sealed.cipherSha256,
        sealed.cipherSize,
        row.id,
      );
      if (result.changes === 0) {
        // Deleted meanwhile: drop the copy.
        deleteQuietly(target);
        continue;
      }
      deleteQuietly(source);
      await recordCustody(row.incident_id, row.id, "encrypted", {
        scheme: sealed.encryption,
        sha256: sealed.sha256,
        cipherSha256: sealed.cipherSha256,
        cipherSize: sealed.cipherSize,
        keyId: sealed.keyId,
        reason: "saved_before_encryption",
      });
      done++;
    } catch {
      deleteQuietly(target);
    }
  }
  if (done > 0) notify();
  return done;
}

/** How many files (photos, videos and voice note) an incident has. */
export async function countEvidence(incidentId: string): Promise<number> {
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM evidence_items WHERE incident_id = ?",
    incidentId,
  );
  return row?.n ?? 0;
}

export async function incidentExists(id: string): Promise<boolean> {
  const row = await db.getFirstAsync<{ n: number }>(
    "SELECT COUNT(*) AS n FROM incidents WHERE id = ?",
    id,
  );
  return (row?.n ?? 0) > 0;
}

/**
 * Saves an incident restored from the account's encrypted copies. Its
 * files arrive already encrypted (and checked): they're moved into place
 * as they are, then recorded in one transaction. Coordinates and the
 * street address were never uploaded, so only the city comes back.
 */
export async function importIncident(
  incident: RestorableIncident,
  files: { evidenceId: string; file: File }[],
): Promise<void> {
  const dir = evidenceDir(incident.id);
  dir.create({ intermediates: true, idempotent: true });
  const byId = new Map(files.map((f) => [f.evidenceId, f.file]));
  const placed: File[] = [];
  try {
    for (const e of incident.evidence) {
      const source = byId.get(e.id);
      if (!source) throw new Error("missing file");
      const target = new File(dir, `${e.id}.${ENCRYPTED_EXTENSION}`);
      source.move(target);
      placed.push(target);
    }
    const now = new Date().toISOString();
    await db.withExclusiveTransactionAsync(async (txn) => {
      await txn.runAsync(
        `INSERT INTO incidents
           (id, status, type, description, city, occurred_at,
            occurred_at_source, created_at, updated_at, analysis_requested_at)
         VALUES (?, 'draft', ?, ?, ?, ?, ?, ?, ?, ?)`,
        incident.id,
        incident.type,
        incident.description,
        incident.city,
        incident.occurredAt,
        incident.occurredAtSource,
        now,
        now,
        incident.analysisRequested ? now : null,
      );
      for (const e of incident.evidence) {
        await txn.runAsync(
          `INSERT INTO evidence_items
             (id, incident_id, kind, path, mime, size_bytes, duration_ms,
              width, height, has_audio, sha256, captured_at, encryption,
              key_id, wrapped_key, cipher_sha256, cipher_size, origin)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          e.id,
          incident.id,
          e.kind,
          `${ROOT}/${incident.id}/${e.id}.${ENCRYPTED_EXTENSION}`,
          e.mime,
          e.sizeBytes,
          e.durationMs,
          e.width,
          e.height,
          e.hasAudio == null ? null : e.hasAudio ? 1 : 0,
          e.sha256,
          e.capturedAt,
          ENCRYPTION_SCHEME,
          e.keyId,
          e.wrappedKey,
          e.cipherSha256,
          e.cipherSize,
          e.origin,
        );
      }
    });
  } catch (error) {
    placed.forEach(deleteQuietly);
    if (dir.exists && dir.list().length === 0) dir.delete();
    throw error;
  }
  for (const e of incident.evidence) {
    await recordCustody(incident.id, e.id, "restored", {
      sha256: e.sha256,
      cipherSha256: e.cipherSha256,
      cipherSize: e.cipherSize,
    });
  }
  notify();
}

export type IncidentPatch = {
  type?: IncidentType | null;
  description?: string | null;
  location?: IncidentLocation | null;
  /**
   * When it happened, set by the person (ISO). Null gives the time back to
   * the evidence: the earliest dated photo or video, else when the first
   * one was added.
   */
  occurredAt?: string | null;
};

/**
 * Applies a draft edit and bumps the incident's revision. Returns the new
 * revision and the fields that actually changed (none: nothing written).
 */
export async function updateIncident(
  id: string,
  patch: IncidentPatch,
): Promise<{ revision: number; changed: IncidentField[] }> {
  const sets: string[] = [];
  const values: (string | number | null)[] = [];
  const changed: IncidentField[] = [];

  if (patch.type !== undefined) {
    if (patch.type !== null && !isIncidentType(patch.type)) {
      throw new Error(`Unknown incident type: ${patch.type}`);
    }
    sets.push("type = ?");
    values.push(patch.type);
    changed.push("type");
  }
  if (patch.description !== undefined) {
    const text = patch.description?.trim().slice(0, DESCRIPTION_MAX_LENGTH);
    sets.push("description = ?");
    values.push(text ? text : null);
    changed.push("description");
  }
  if (patch.location !== undefined) {
    const loc = patch.location;
    sets.push(
      "latitude = ?, longitude = ?, location_accuracy_m = ?, address = ?, city = ?, located_at = ?",
    );
    values.push(
      loc?.latitude ?? null,
      loc?.longitude ?? null,
      loc?.accuracyM ?? null,
      loc?.address ?? null,
      loc?.city ?? null,
      loc?.locatedAt ?? null,
    );
    changed.push("location");
  }
  if (patch.occurredAt !== undefined) {
    if (patch.occurredAt === null) {
      sets.push(
        `occurred_at = COALESCE(
           (SELECT MIN(captured_at) FROM evidence_items
             WHERE incident_id = incidents.id AND kind != 'voice'
               AND origin != 'library_undated'),
           (SELECT MIN(captured_at) FROM evidence_items
             WHERE incident_id = incidents.id),
           created_at),
         occurred_at_source = 'evidence'`,
      );
    } else {
      const time = Date.parse(patch.occurredAt);
      if (Number.isNaN(time)) {
        throw new Error(`Invalid time: ${patch.occurredAt}`);
      }
      sets.push("occurred_at = ?, occurred_at_source = 'person'");
      values.push(new Date(time).toISOString());
    }
    changed.push("time");
  }

  let revision = 0;
  if (changed.length > 0) {
    await db.withExclusiveTransactionAsync(async (txn) => {
      const result = await txn.runAsync(
        `UPDATE incidents
            SET ${sets.join(", ")}, updated_at = ?, revision = revision + 1
          WHERE id = ?`,
        ...values,
        new Date().toISOString(),
        id,
      );
      if (result.changes === 0) throw new Error(`Incident ${id} not found`);
      const row = await txn.getFirstAsync<{ revision: number }>(
        "SELECT revision FROM incidents WHERE id = ?",
        id,
      );
      revision = row?.revision ?? 0;
    });
    notify();
  }
  return { revision, changed };
}

/** Records that the server accepted an analysis request for this incident. */
export async function markAnalysisRequested(id: string, at: Date = new Date()) {
  const result = await db.runAsync(
    `UPDATE incidents
        SET analysis_requested_at = ?, updated_at = ?, revision = revision + 1
      WHERE id = ?`,
    at.toISOString(),
    at.toISOString(),
    id,
  );
  if (result.changes === 0) throw new Error(`Incident ${id} not found`);
  notify();
}

/** Removes one piece of evidence. The file goes once the row is gone. */
export async function deleteEvidence(
  evidenceId: string,
): Promise<{ incidentId: string; kind: EvidenceKind } | null> {
  let removed: {
    incident_id: string;
    kind: EvidenceKind;
    path: string;
  } | null = null;
  await db.withExclusiveTransactionAsync(async (txn) => {
    removed = await txn.getFirstAsync(
      "SELECT incident_id, kind, path FROM evidence_items WHERE id = ?",
      evidenceId,
    );
    if (!removed) return;
    await txn.runAsync("DELETE FROM evidence_items WHERE id = ?", evidenceId);
    await txn.runAsync(
      "UPDATE incidents SET updated_at = ?, revision = revision + 1 WHERE id = ?",
      new Date().toISOString(),
      removed.incident_id,
    );
  });
  const row = removed as {
    incident_id: string;
    kind: EvidenceKind;
    path: string;
  } | null;
  if (!row) return null;
  deleteFileQuietly(row.path);
  await recordCustody(row.incident_id, evidenceId, "evidence_deleted", {
    kind: row.kind,
  });
  notify();
  return { incidentId: row.incident_id, kind: row.kind };
}

/** Deletes a draft: its rows (cascade) first, then its folder of files. */
export async function deleteIncident(
  id: string,
): Promise<{ evidenceCount: number } | null> {
  let evidenceCount = -1;
  await db.withExclusiveTransactionAsync(async (txn) => {
    const row = await txn.getFirstAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM evidence_items WHERE incident_id = ?",
      id,
    );
    const result = await txn.runAsync("DELETE FROM incidents WHERE id = ?", id);
    evidenceCount = result.changes > 0 ? (row?.n ?? 0) : -1;
  });
  if (evidenceCount < 0) return null;
  try {
    const dir = evidenceDir(id);
    if (dir.exists) dir.delete();
  } catch {
    // Left for sweepOrphanFiles().
  }
  notify();
  return { evidenceCount };
}

/**
 * Erases every incident on this phone: all rows, then all evidence files.
 * Used when someone deletes their account and chooses to remove local data.
 */
export async function deleteAllIncidents(): Promise<number> {
  let count = 0;
  await db.withExclusiveTransactionAsync(async (txn) => {
    const row = await txn.getFirstAsync<{ n: number }>(
      "SELECT COUNT(*) AS n FROM incidents",
    );
    count = row?.n ?? 0;
    await txn.runAsync("DELETE FROM incidents");
  });
  try {
    const root = new Directory(Paths.document, ROOT);
    if (root.exists) root.delete();
  } catch {
    // Left for sweepOrphanFiles().
  }
  notify();
  return count;
}

/**
 * Deletes evidence files and incident folders the database doesn't know
 * (left by a crash between a file operation and its transaction). Only
 * touches items older than ORPHAN_MIN_AGE_MS. Returns how many were removed.
 */
export async function sweepOrphanFiles(): Promise<number> {
  const root = new Directory(Paths.document, ROOT);
  if (!root.exists) return 0;

  const known = new Set(
    (
      await db.getAllAsync<{ path: string }>("SELECT path FROM evidence_items")
    ).map((row) => row.path),
  );
  const incidents = new Set(
    (await db.getAllAsync<{ id: string }>("SELECT id FROM incidents")).map(
      (row) => row.id,
    ),
  );
  const cutoff = Date.now() - ORPHAN_MIN_AGE_MS;
  const isOld = (time: number | undefined) => time != null && time < cutoff;
  let removed = 0;

  for (const entry of root.list()) {
    if (!(entry instanceof Directory)) continue;
    const incidentId = entry.name;
    for (const item of entry.list()) {
      if (!(item instanceof File)) continue;
      const path = `${ROOT}/${incidentId}/${item.name}`;
      if (!known.has(path) && isOld(item.info().modificationTime)) {
        item.delete();
        removed++;
      }
    }
    if (
      !incidents.has(incidentId) &&
      entry.list().length === 0 &&
      isOld(entry.info().modificationTime)
    ) {
      entry.delete();
    }
  }
  return removed;
}

// --- reads -----------------------------------------------------------------

type SummaryRow = {
  id: string;
  status: IncidentStatus;
  type: string | null;
  description: string | null;
  city: string | null;
  occurred_at: string;
  updated_at: string;
  video_count: number | null;
  photo_count: number | null;
  voice_count: number | null;
  analysis_requested_at: string | null;
};

export async function listIncidents(
  limit?: number,
): Promise<IncidentSummary[]> {
  const rows = await db.getAllAsync<SummaryRow>(
    `SELECT i.id, i.status, i.type, i.description, i.city, i.occurred_at, i.updated_at,
            i.analysis_requested_at,
            SUM(e.kind = 'video') AS video_count,
            SUM(e.kind = 'photo') AS photo_count,
            SUM(e.kind = 'voice') AS voice_count
       FROM incidents i
       LEFT JOIN evidence_items e ON e.incident_id = i.id
      GROUP BY i.id
      ORDER BY i.updated_at DESC
      LIMIT ?`,
    limit ?? -1,
  );
  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    type: isIncidentType(row.type) ? row.type : null,
    description: row.description,
    city: row.city,
    occurredAt: row.occurred_at,
    updatedAt: row.updated_at,
    videoCount: row.video_count ?? 0,
    photoCount: row.photo_count ?? 0,
    voiceCount: row.voice_count ?? 0,
    analysisRequestedAt: row.analysis_requested_at,
  }));
}

type DetailRow = {
  id: string;
  status: IncidentStatus;
  type: string | null;
  description: string | null;
  latitude: number | null;
  longitude: number | null;
  location_accuracy_m: number | null;
  address: string | null;
  city: string | null;
  located_at: string | null;
  occurred_at: string;
  occurred_at_source: string;
  updated_at: string;
  revision: number;
  analysis_requested_at: string | null;
};

type EvidenceRow = {
  id: string;
  kind: EvidenceKind;
  path: string;
  mime: string;
  size_bytes: number;
  duration_ms: number | null;
  width: number | null;
  height: number | null;
  has_audio: number | null;
  waveform: string | null;
  sha256: string;
  captured_at: string;
  origin: string;
  encryption: string | null;
  key_id: string | null;
  wrapped_key: string | null;
  cipher_sha256: string | null;
  cipher_size: number | null;
};

function parseWaveform(json: string | null): number[] | null {
  if (!json) return null;
  try {
    const value = JSON.parse(json);
    return Array.isArray(value) ? value.map(Number) : null;
  } catch {
    return null;
  }
}

export async function getIncident(id: string): Promise<IncidentDetail | null> {
  const row = await db.getFirstAsync<DetailRow>(
    `SELECT id, status, type, description, latitude, longitude,
            location_accuracy_m, address, city, located_at, occurred_at,
            occurred_at_source, updated_at, revision, analysis_requested_at
       FROM incidents WHERE id = ?`,
    id,
  );
  if (!row) return null;

  const evidence = (
    await db.getAllAsync<EvidenceRow>(
      `SELECT id, kind, path, mime, size_bytes, duration_ms, width, height,
              has_audio, waveform, sha256, captured_at, origin, encryption,
              key_id, wrapped_key, cipher_sha256, cipher_size
         FROM evidence_items WHERE incident_id = ?
        ORDER BY captured_at ASC`,
      id,
    )
  ).map((e): Evidence => ({
    id: e.id,
    kind: e.kind,
    uri: new File(Paths.document, e.path).uri,
    mime: e.mime,
    sizeBytes: e.size_bytes,
    durationMs: e.duration_ms,
    width: e.width,
    height: e.height,
    hasAudio: e.has_audio == null ? null : e.has_audio === 1,
    waveform: parseWaveform(e.waveform),
    sha256: e.sha256,
    origin: isEvidenceOrigin(e.origin) ? e.origin : "camera",
    capturedAt: e.captured_at,
    encryption:
      e.encryption === ENCRYPTION_SCHEME
        ? (e.encryption as EncryptionScheme)
        : null,
    keyId: e.key_id,
    wrappedKey: e.wrapped_key,
    cipherSha256: e.cipher_sha256,
    cipherSize: e.cipher_size,
  }));

  return {
    id: row.id,
    status: row.status,
    type: isIncidentType(row.type) ? row.type : null,
    description: row.description,
    location:
      row.latitude != null && row.longitude != null && row.located_at
        ? {
            latitude: row.latitude,
            longitude: row.longitude,
            accuracyM: row.location_accuracy_m,
            address: row.address,
            city: row.city,
            locatedAt: row.located_at,
          }
        : null,
    occurredAt: row.occurred_at,
    occurredAtSource: isOccurredAtSource(row.occurred_at_source)
      ? row.occurred_at_source
      : "evidence",
    updatedAt: row.updated_at,
    revision: row.revision,
    analysisRequestedAt: row.analysis_requested_at,
    media: evidence.filter((e) => e.kind !== "voice"),
    voiceNote: evidence.find((e) => e.kind === "voice") ?? null,
  };
}

/** Incidents, newest first; refreshes after any write. */
export function useIncidents(limit?: number) {
  const query = useCallback(() => listIncidents(limit), [limit]);
  const { value } = useLiveQuery(query);
  return { incidents: value ?? null, loading: value === undefined };
}

/** One incident with its evidence; refreshes after any write. null: not found. */
export function useIncident(id: string) {
  const query = useCallback(() => getIncident(id), [id]);
  const { value, failed } = useLiveQuery(query);
  return { incident: value ?? null, loading: value === undefined && !failed };
}
