import type { CustodyEntry } from "@/lib/custody/model";
import { ENCRYPTION_SCHEME } from "@/lib/vault/format";
import { isKeyBackup, type KeyBackup } from "@/lib/vault/keyring";
import type { RestorableIncident } from "@/lib/vault/restore-model";
import { appendCustody } from "@/server/custody/log";
import type { ServiceResult } from "@/server/incidents/service";
import { isIncidentId } from "@/server/incidents/service";
import type { IncidentStore } from "@/server/incidents/store";

// The vault API's rules (keyring backup, restore on a new device), apart
// from HTTP so they're tested. The server only ever stores or hands out
// sealed data: the backup it can't open, and links to encrypted files.

export type VaultServiceDeps = {
  store: IncidentStore;
  /** A short-lived link to a stored (encrypted) file. */
  signedUrl(path: string, ttlSeconds: number): Promise<string>;
  /** Tells the person's other devices (security notice). */
  notify?(request: { userId: string; exceptToken: string | null }): Promise<void>;
};

const DOWNLOAD_TTL_S = 600;
const notFound = { status: 404 as const, body: { error: "Not found" } };
const invalid = { status: 400 as const, body: { error: "Invalid request" } };

/** GET /api/vault/backup */
export async function getBackup(
  deps: VaultServiceDeps,
  userId: string,
): Promise<ServiceResult<{ backup: KeyBackup | null }>> {
  return {
    status: 200,
    body: { backup: await deps.store.getKeyBackup(userId) },
  };
}

/** PUT /api/vault/backup: replaces the sealed keyring. */
export async function putBackup(
  deps: VaultServiceDeps,
  userId: string,
  body: unknown,
  /** The device making the change: not notified about its own change. */
  fromToken: string | null = null,
): Promise<ServiceResult<{ backup: KeyBackup }>> {
  const backup = (body as { backup?: unknown } | null)?.backup;
  if (!isKeyBackup(backup)) return invalid;
  const clean: KeyBackup = {
    version: 1,
    kdf: { ...backup.kdf },
    sealed: backup.sealed,
    keyIds: [...new Set(backup.keyIds)].sort(),
  };
  await deps.store.saveKeyBackup(userId, clean);
  // A changed passphrase is a security event: the person's other devices
  // hear about it, so a change they didn't make doesn't go unnoticed.
  await deps.notify?.({ userId, exceptToken: fromToken }).catch(() => {});
  return { status: 200, body: { backup: clean } };
}

/** DELETE /api/vault/backup */
export async function deleteBackup(
  deps: VaultServiceDeps,
  userId: string,
): Promise<ServiceResult<null>> {
  await deps.store.deleteKeyBackup(userId);
  return { status: 204, body: null };
}

/**
 * GET /api/incidents: the person's incidents with their encrypted files,
 * for restoring them on another device. Only stored, encrypted files are
 * listed.
 */
export async function listRestorable(
  deps: VaultServiceDeps,
  userId: string,
): Promise<ServiceResult<{ incidents: RestorableIncident[] }>> {
  const incidents = await deps.store.listIncidents(userId);
  const result: RestorableIncident[] = [];
  for (const incident of incidents) {
    const evidence = (await deps.store.listEvidence(incident.id)).filter(
      (e) =>
        e.uploadStatus === "verified" &&
        e.encryption === ENCRYPTION_SCHEME &&
        e.keyId &&
        e.wrappedKey &&
        e.cipherSha256 &&
        e.cipherSize != null,
    );
    if (evidence.length === 0) continue;
    result.push({
      id: incident.id,
      type: incident.type,
      description: incident.description,
      occurredAt: incident.occurredAt,
      occurredAtSource: incident.occurredAtSource,
      city: incident.city,
      language: incident.language,
      analysisRequested: incident.analysisVersion > 0,
      evidence: evidence.map((e) => ({
        id: e.id,
        kind: e.kind,
        mime: e.mime,
        sizeBytes: e.sizeBytes,
        durationMs: e.durationMs,
        width: e.width,
        height: e.height,
        hasAudio: e.hasAudio,
        sha256: e.sha256Client,
        capturedAt: e.capturedAt,
        origin: e.origin,
        keyId: e.keyId!,
        wrappedKey: e.wrappedKey!,
        cipherSha256: e.cipherSha256!,
        cipherSize: e.cipherSize!,
      })),
    });
  }
  return { status: 200, body: { incidents: result } };
}

/**
 * GET /api/incidents/:id/evidence/:evidenceId: a 10-minute link to the
 * encrypted file, for its owner. What it serves can't be read without the
 * owner's keys.
 */
export async function evidenceDownload(
  deps: VaultServiceDeps,
  userId: string,
  incidentId: unknown,
  evidenceId: unknown,
): Promise<ServiceResult<{ url: string; expiresInSeconds: number }>> {
  if (!isIncidentId(incidentId) || !isIncidentId(evidenceId)) return notFound;
  const incident = await deps.store.getIncident(incidentId.toLowerCase());
  if (!incident || incident.userId !== userId || incident.status === "deleting") {
    return notFound;
  }
  const evidence = (await deps.store.listEvidence(incident.id)).find(
    (e) => e.id === evidenceId.toLowerCase(),
  );
  if (
    !evidence ||
    evidence.uploadStatus !== "verified" ||
    evidence.encryption !== ENCRYPTION_SCHEME ||
    !evidence.imagekitPath
  ) {
    return notFound;
  }
  const url = await deps.signedUrl(evidence.imagekitPath, DOWNLOAD_TTL_S);
  await appendCustody(deps.store, incident.id, evidence.id, "download_link_issued", {
    expiresInSeconds: DOWNLOAD_TTL_S,
    encrypted: true,
  });
  return { status: 200, body: { url, expiresInSeconds: DOWNLOAD_TTL_S } };
}

/**
 * GET /api/incidents/:id/custody: the server's chain of custody for the
 * incident, for its owner.
 */
export async function getCustody(
  deps: VaultServiceDeps,
  userId: string,
  incidentId: unknown,
): Promise<ServiceResult<{ entries: CustodyEntry[] }>> {
  if (!isIncidentId(incidentId)) return notFound;
  const incident = await deps.store.getIncident(incidentId.toLowerCase());
  if (!incident || incident.userId !== userId) return notFound;
  return {
    status: 200,
    body: { entries: await deps.store.listCustody(incident.id) },
  };
}
