import { Directory, File, Paths } from "expo-file-system";

import { apiFetch } from "@/lib/api";
import { importIncident, incidentExists } from "@/lib/incidents/repository";
import { ENCRYPTED_EXTENSION } from "@/lib/vault/format";
import {
  parseRestorable,
  type RestorableIncident,
} from "@/lib/vault/restore-model";
import { getKeyring } from "@/lib/vault/vault";

// Restoring incidents on this device from the encrypted copies stored with
// the account: each file is downloaded as it's stored (encrypted), checked
// against its fingerprint, and saved as is. It opens only if this device's
// keyring holds its key (after restoring the passphrase backup).

type GetToken = () => Promise<string | null>;

async function get(getToken: GetToken, path: string) {
  const token = await getToken();
  if (!token) throw new Error("signed-out");
  const response = await apiFetch(path, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!response.ok) throw new Error(`${path} ${response.status}`);
  return response.json() as Promise<unknown>;
}

/** Incidents stored with the account that aren't on this device. */
export async function listMissingIncidents(
  getToken: GetToken,
): Promise<RestorableIncident[]> {
  const incidents = parseRestorable(await get(getToken, "/api/incidents"));
  if (!incidents) throw new Error("restore list unreadable");
  const ring = await getKeyring();
  const missing: RestorableIncident[] = [];
  for (const incident of incidents) {
    if (await incidentExists(incident.id)) continue;
    // Only files this device can open.
    const evidence = incident.evidence.filter((e) => ring.keys[e.keyId]);
    if (evidence.length > 0) missing.push({ ...incident, evidence });
  }
  return missing;
}

export type RestoreProgress = { done: number; total: number };

/**
 * Downloads and saves the given incidents. Returns how many were restored;
 * an incident whose files can't all be fetched and checked is skipped
 * whole (nothing half-restored).
 */
export async function restoreIncidents(
  getToken: GetToken,
  incidents: RestorableIncident[],
  onProgress?: (progress: RestoreProgress) => void,
): Promise<number> {
  const total = incidents.reduce((n, i) => n + i.evidence.length, 0);
  let done = 0;
  let restored = 0;
  const staging = new Directory(Paths.cache, "vault-restore");
  staging.create({ intermediates: true, idempotent: true });
  try {
    for (const incident of incidents) {
      const files: { evidenceId: string; file: File }[] = [];
      try {
        for (const e of incident.evidence) {
          const link = (await get(
            getToken,
            `/api/incidents/${incident.id}/evidence/${e.id}`,
          )) as { url?: unknown };
          if (typeof link.url !== "string" || !link.url.startsWith("https://")) {
            throw new Error("bad link");
          }
          const target = new File(staging, `${e.id}.${ENCRYPTED_EXTENSION}`);
          if (target.exists) target.delete();
          const file = await File.downloadFileAsync(link.url, target);
          // Exactly the stored file, or nothing.
          if (
            file.size !== e.cipherSize ||
            (await file.digest("SHA-256")) !== e.cipherSha256
          ) {
            file.delete();
            throw new Error("integrity");
          }
          files.push({ evidenceId: e.id, file });
          onProgress?.({ done: ++done, total });
        }
        await importIncident(incident, files);
        restored++;
      } catch {
        for (const { file } of files) if (file.exists) file.delete();
      }
    }
  } finally {
    if (staging.exists) staging.delete();
  }
  return restored;
}
