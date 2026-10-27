import { Directory, File, Paths } from "expo-file-system";
import { useCallback, useEffect, useState } from "react";

import { db } from "@/lib/db/database";
import { uuid } from "@/lib/uuid";

// Incidents and their evidence, stored on the device. A capture becomes
// evidence in three steps: move the camera's temp file into the app's
// private storage, fingerprint it (SHA-256), then record it in SQLite in one
// transaction. If any step fails the file is removed, so storage and
// database never disagree.

export type EvidenceKind = "video" | "photo";
export type IncidentStatus = "draft";

export type IncidentSummary = {
  id: string;
  status: IncidentStatus;
  title: string | null;
  occurredAt: string;
  updatedAt: string;
  videoCount: number;
  photoCount: number;
};

export type Capture = {
  /** Temporary file from the camera (cache directory). */
  uri: string;
  kind: EvidenceKind;
  capturedAt: Date;
  durationMs?: number | null;
  width?: number | null;
  height?: number | null;
  /** Video only: false when recorded without microphone access. */
  hasAudio?: boolean | null;
};

export type SavedEvidence = {
  incidentId: string;
  evidenceId: string;
  isNewIncident: boolean;
  sizeBytes: number;
  sha256: string;
};

const ROOT = "incidents";

const MIME: Record<string, string> = {
  mov: "video/quicktime",
  mp4: "video/mp4",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  heic: "image/heic",
  png: "image/png",
};

function evidenceDir(incidentId: string) {
  return new Directory(Paths.document, ROOT, incidentId);
}

/** Absolute URI of a stored evidence file, from its relative path. */
export function evidenceUri(path: string) {
  return new File(Paths.document, path).uri;
}

// --- change notifications, so lists refresh after a save -----------------

const listeners = new Set<() => void>();
function notify() {
  listeners.forEach((listener) => listener());
}

// --- writes ----------------------------------------------------------------

/**
 * Saves one capture as evidence. With `incidentId` null, a new draft
 * incident is created for it (the first capture of a recording session).
 */
export async function saveCapture(
  incidentId: string | null,
  capture: Capture,
): Promise<SavedEvidence> {
  const isNewIncident = incidentId === null;
  const id = incidentId ?? uuid();
  const evidenceId = uuid();

  const source = new File(capture.uri);
  const extension = (source.extension.replace(".", "") || "bin").toLowerCase();
  const dir = evidenceDir(id);
  dir.create({ intermediates: true, idempotent: true });
  const target = new File(dir, `${evidenceId}.${extension}`);

  await source.move(target);
  try {
    const sha256 = await target.digest("SHA-256");
    const sizeBytes = target.size;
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
        await txn.runAsync(
          "UPDATE incidents SET updated_at = ? WHERE id = ?",
          now,
          id,
        );
      }
      await txn.runAsync(
        `INSERT INTO evidence_items
           (id, incident_id, kind, path, mime, size_bytes, duration_ms, width,
            height, has_audio, sha256, captured_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        evidenceId,
        id,
        capture.kind,
        `${ROOT}/${id}/${evidenceId}.${extension}`,
        MIME[extension] ?? "application/octet-stream",
        sizeBytes,
        capture.durationMs ?? null,
        capture.width ?? null,
        capture.height ?? null,
        capture.hasAudio == null ? null : capture.hasAudio ? 1 : 0,
        sha256,
        capturedAt,
      );
    });

    notify();
    return { incidentId: id, evidenceId, isNewIncident, sizeBytes, sha256 };
  } catch (error) {
    // Never keep a file the database doesn't know about.
    if (target.exists) target.delete();
    if (isNewIncident && dir.exists && dir.list().length === 0) dir.delete();
    throw error;
  }
}

// --- reads -----------------------------------------------------------------

type IncidentRow = {
  id: string;
  status: IncidentStatus;
  title: string | null;
  occurred_at: string;
  updated_at: string;
  video_count: number;
  photo_count: number;
};

export async function listIncidents(
  limit?: number,
): Promise<IncidentSummary[]> {
  const rows = await db.getAllAsync<IncidentRow>(
    `SELECT i.id, i.status, i.title, i.occurred_at, i.updated_at,
            SUM(e.kind = 'video') AS video_count,
            SUM(e.kind = 'photo') AS photo_count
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
    title: row.title,
    occurredAt: row.occurred_at,
    updatedAt: row.updated_at,
    videoCount: row.video_count ?? 0,
    photoCount: row.photo_count ?? 0,
  }));
}

/** Incidents, newest first; refreshes whenever evidence is saved. */
export function useIncidents(limit?: number) {
  const [incidents, setIncidents] = useState<IncidentSummary[] | null>(null);

  const load = useCallback(() => {
    listIncidents(limit).then(setIncidents, () => setIncidents([]));
  }, [limit]);

  useEffect(() => {
    load();
    listeners.add(load);
    return () => {
      listeners.delete(load);
    };
  }, [load]);

  return { incidents, loading: incidents === null };
}
