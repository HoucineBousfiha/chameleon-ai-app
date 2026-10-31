import { useCallback, useEffect, useState } from "react";

import { apiFetch } from "@/lib/api";
import { currentPushToken } from "@/lib/push/notifications";
import { deviceAead, randomBytes } from "@/lib/vault/device";
import {
  isKeyBackup,
  openKeyring,
  sealKeyring,
  type KeyBackup,
} from "@/lib/vault/keyring";
import { addKeys, getKeyring, subscribeKeyring } from "@/lib/vault/vault";

// The recovery passphrase: the keyring, sealed on this device with a key
// derived from the passphrase (Argon2id), stored with the account. The
// passphrase itself never leaves the device and isn't kept anywhere, so a
// forgotten one can't be recovered by anyone, including us.

type GetToken = () => Promise<string | null>;

async function call(getToken: GetToken, init: RequestInit = {}) {
  const token = await getToken();
  if (!token) throw new Error("signed-out");
  const device = currentPushToken();
  return apiFetch("/api/vault/backup", {
    ...init,
    headers: {
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      Authorization: `Bearer ${token}`,
      // This device isn't told about its own passphrase change.
      ...(device ? { "X-Push-Token": device } : {}),
    },
  });
}

export async function fetchBackup(getToken: GetToken): Promise<KeyBackup | null> {
  const response = await call(getToken);
  if (!response.ok) throw new Error(`backup ${response.status}`);
  const body = (await response.json()) as { backup?: unknown };
  if (body.backup === null) return null;
  if (!isKeyBackup(body.backup)) throw new Error("backup unreadable");
  return body.backup;
}

async function upload(getToken: GetToken, backup: KeyBackup) {
  const response = await call(getToken, {
    method: "PUT",
    body: JSON.stringify({ backup }),
  });
  if (!response.ok) throw new Error(`backup ${response.status}`);
}

/** Seals this device's keyring with `passphrase` and stores it. */
export async function saveBackup(options: {
  getToken: GetToken;
  userId: string;
  passphrase: string;
  onProgress?: (fraction: number) => void;
}): Promise<KeyBackup> {
  const backup = await sealKeyring({
    aead: deviceAead,
    keyring: await getKeyring(),
    passphrase: options.passphrase,
    userId: options.userId,
    salt: randomBytes(16),
    nonce: randomBytes(12),
    onProgress: options.onProgress,
  });
  await upload(options.getToken, backup);
  return backup;
}

/**
 * Opens the stored backup with `passphrase`, adds its keys to this
 * device, and stores it again with this device's key included. Throws
 * VaultError("authentication_failed") for a wrong passphrase.
 */
export async function restoreBackup(options: {
  getToken: GetToken;
  userId: string;
  passphrase: string;
  onProgress?: (fraction: number) => void;
}): Promise<void> {
  const backup = await fetchBackup(options.getToken);
  if (!backup) throw new Error("no-backup");
  // Two derivations (open, then seal again): half the progress each.
  const restored = await openKeyring({
    aead: deviceAead,
    backup,
    passphrase: options.passphrase,
    userId: options.userId,
    onProgress: (p) => options.onProgress?.(p / 2),
  });
  await addKeys(restored);
  await saveBackup({
    ...options,
    onProgress: (p) => options.onProgress?.(0.5 + p / 2),
  });
}

export async function removeBackup(getToken: GetToken) {
  const response = await call(getToken, { method: "DELETE" });
  if (!response.ok) throw new Error(`backup ${response.status}`);
}

/**
 * none: no passphrase set. current: the backup holds every key on this
 * device. outdated: this device has a key the backup lacks (set the
 * passphrase again). restorable: the backup holds keys this device lacks.
 */
export type BackupState =
  | { kind: "loading" }
  | { kind: "unavailable" }
  | { kind: "none" }
  | { kind: "current" | "outdated" | "restorable"; backup: KeyBackup };

export function backupState(backup: KeyBackup | null, localIds: string[]): BackupState {
  if (!backup) return { kind: "none" };
  if (backup.keyIds.some((id) => !localIds.includes(id))) {
    return { kind: "restorable", backup };
  }
  if (localIds.some((id) => !backup.keyIds.includes(id))) {
    return { kind: "outdated", backup };
  }
  return { kind: "current", backup };
}

/** `getToken` must keep its identity across renders (useGetToken). */
export function useBackupState(getToken: GetToken, signedIn: boolean) {
  const [state, setState] = useState<BackupState>({ kind: "loading" });
  const [nonce, setNonce] = useState(0);

  useEffect(() => subscribeKeyring(() => setNonce((n) => n + 1)), []);

  useEffect(() => {
    if (!signedIn) return;
    let alive = true;
    void (async () => {
      try {
        const [backup, ring] = await Promise.all([fetchBackup(getToken), getKeyring()]);
        if (alive) setState(backupState(backup, Object.keys(ring.keys)));
      } catch {
        if (alive) setState({ kind: "unavailable" });
      }
    })();
    return () => {
      alive = false;
    };
  }, [getToken, signedIn, nonce]);

  const refresh = useCallback(() => setNonce((n) => n + 1), []);
  return { state: signedIn ? state : ({ kind: "unavailable" } as BackupState), refresh };
}
