import { Directory, File, FileMode, Paths } from "expo-file-system";
import * as SecureStore from "expo-secure-store";
import { useEffect, useState } from "react";

import { deviceAead, randomBytes } from "@/lib/vault/device";
import {
  DEFAULT_CHUNK_BYTES,
  decryptStream,
  ENCRYPTION_SCHEME,
  encryptStream,
  NONCE_PREFIX_BYTES,
  toBase64,
  type EncryptionScheme,
} from "@/lib/vault/format";
import {
  isKeyring,
  mergeKeyrings,
  newKeyId,
  unwrapDataKey,
  wrapDataKey,
  type Keyring,
} from "@/lib/vault/keyring";

// The evidence vault on the device. Every photo, video and voice note is
// stored encrypted (CHEV1, src/lib/vault/format.ts) from the moment it's
// saved; nothing readable stays in the app's files.
//
// - The keyring (master keys) lives in the device keychain, readable only
//   while the device is unlocked and never copied to another device or to
//   a backup (WHEN_UNLOCKED_THIS_DEVICE_ONLY). It's also kept in memory for
//   the app session, so a save never fails because the screen locked.
// - Opening evidence decrypts it to a private temporary copy, which goes
//   as soon as evidence relocks (the app leaves the foreground) and at
//   every launch.

const KEYRING_ITEM = "chameleon.vault.keyring.v1";
const OPENED_DIR = "vault-opened";
const STORE_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

// --- keyring ------------------------------------------------------------------

let keyring: Keyring | null = null;
let loading: Promise<Keyring> | null = null;
const keyringListeners = new Set<() => void>();

async function load(): Promise<Keyring> {
  const stored = await SecureStore.getItemAsync(KEYRING_ITEM, STORE_OPTIONS);
  if (stored) {
    const parsed: unknown = JSON.parse(stored);
    if (!isKeyring(parsed)) throw new Error("Keyring unreadable");
    return parsed;
  }
  // First use on this device: a fresh master key.
  const id = newKeyId(randomBytes(8));
  const created: Keyring = {
    version: 1,
    current: id,
    keys: { [id]: toBase64(randomBytes(32)) },
  };
  await SecureStore.setItemAsync(
    KEYRING_ITEM,
    JSON.stringify(created),
    STORE_OPTIONS,
  );
  return created;
}

/** The keyring, created on first use. Call early so saves never wait. */
export function getKeyring(): Promise<Keyring> {
  if (keyring) return Promise.resolve(keyring);
  loading ??= load().then(
    (ring) => {
      keyring = ring;
      loading = null;
      return ring;
    },
    (error) => {
      loading = null;
      throw error;
    },
  );
  return loading;
}

/** Adds keys restored from a backup (the device's own key stays current). */
export async function addKeys(restored: Keyring): Promise<Keyring> {
  const merged = mergeKeyrings(await getKeyring(), restored);
  await SecureStore.setItemAsync(
    KEYRING_ITEM,
    JSON.stringify(merged),
    STORE_OPTIONS,
  );
  keyring = merged;
  keyringListeners.forEach((listener) => listener());
  return merged;
}

export function subscribeKeyring(listener: () => void) {
  keyringListeners.add(listener);
  return () => {
    keyringListeners.delete(listener);
  };
}

// --- sealing ------------------------------------------------------------------

export type SealedEvidence = {
  encryption: EncryptionScheme;
  /** SHA-256 of the original (hex): the capture fingerprint. */
  sha256: string;
  sizeBytes: number;
  /** SHA-256 and size of the encrypted file, as stored and uploaded. */
  cipherSha256: string;
  cipherSize: number;
  keyId: string;
  wrappedKey: string;
};

/**
 * Encrypts `source` into `target` (a new file) for one evidence item. The
 * fingerprint is taken from the original first, so it still proves what
 * was captured. Leaves `source` in place: the caller deletes it once the
 * database knows about `target`.
 */
export async function sealFile(
  source: File,
  target: File,
  evidenceId: string,
): Promise<SealedEvidence> {
  const ring = await getKeyring();
  const sha256 = await source.digest("SHA-256");
  const sizeBytes = source.size;
  const dataKey = randomBytes(32);
  const input = source.open(FileMode.ReadOnly);
  target.create({ overwrite: true });
  const output = target.open(FileMode.WriteOnly);
  try {
    await encryptStream({
      aead: deviceAead,
      key: dataKey,
      fileId: evidenceId,
      plaintextBytes: sizeBytes,
      noncePrefix: randomBytes(NONCE_PREFIX_BYTES),
      read: (n) => input.readBytes(n),
      write: (bytes) => output.writeBytes(bytes),
      chunkBytes: DEFAULT_CHUNK_BYTES,
    });
  } catch (error) {
    output.close();
    input.close();
    if (target.exists) target.delete();
    throw error;
  }
  output.close();
  input.close();
  const wrapped = await wrapDataKey(
    deviceAead,
    ring,
    dataKey,
    evidenceId,
    randomBytes(12),
  );
  dataKey.fill(0);
  return {
    encryption: ENCRYPTION_SCHEME,
    sha256,
    sizeBytes,
    cipherSha256: await target.digest("SHA-256"),
    cipherSize: target.size,
    ...wrapped,
  };
}

// --- opening ------------------------------------------------------------------

/** What the vault needs to open one piece of evidence. */
export type VaultItem = {
  id: string;
  /** The stored file (encrypted, or an original not yet migrated). */
  uri: string;
  mime: string;
  encryption: EncryptionScheme | null;
  keyId: string | null;
  wrappedKey: string | null;
};

const EXTENSIONS: Record<string, string> = {
  "video/quicktime": "mov",
  "video/mp4": "mp4",
  "image/jpeg": "jpg",
  "image/heic": "heic",
  "image/png": "png",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/3gpp": "3gp",
};

const opened = new Map<string, Promise<string>>();
const openedListeners = new Set<() => void>();

function openedDir() {
  return new Directory(Paths.cache, OPENED_DIR);
}

/** The file's own data key (for an analysis the person asked for). */
export async function dataKeyOf(item: VaultItem): Promise<Uint8Array> {
  if (item.encryption !== ENCRYPTION_SCHEME || !item.keyId || !item.wrappedKey) {
    throw new Error("Evidence not encrypted");
  }
  return unwrapDataKey(
    deviceAead,
    await getKeyring(),
    { keyId: item.keyId, wrappedKey: item.wrappedKey },
    item.id,
  );
}

/** Decrypts an encrypted file into `target`. */
export async function decryptFile(
  source: File,
  target: File,
  item: Pick<VaultItem, "id" | "encryption" | "keyId" | "wrappedKey">,
  onProgress?: (fraction: number) => void,
) {
  const key = await dataKeyOf({ ...item, uri: source.uri, mime: "" });
  const input = source.open(FileMode.ReadOnly);
  target.create({ overwrite: true });
  const output = target.open(FileMode.WriteOnly);
  try {
    await decryptStream({
      aead: deviceAead,
      key,
      expectFileId: item.id,
      read: (n) => input.readBytes(n),
      write: (bytes) => output.writeBytes(bytes),
      onProgress: (done, total) => onProgress?.(total > 0 ? done / total : 1),
    });
  } catch (error) {
    output.close();
    input.close();
    if (target.exists) target.delete();
    throw error;
  } finally {
    key.fill(0);
  }
  output.close();
  input.close();
}

/**
 * A readable copy of the evidence for this session (playback, thumbnails,
 * export), decrypted once and shared. Originals not migrated yet are
 * returned as they are.
 */
export function openEvidence(item: VaultItem): Promise<string> {
  if (item.encryption !== ENCRYPTION_SCHEME) return Promise.resolve(item.uri);
  let pending = opened.get(item.id);
  if (!pending) {
    pending = (async () => {
      const dir = openedDir();
      dir.create({ intermediates: true, idempotent: true });
      const target = new File(dir, `${item.id}.${EXTENSIONS[item.mime] ?? "bin"}`);
      await decryptFile(new File(item.uri), target, item);
      return target.uri;
    })();
    pending.catch(() => opened.delete(item.id));
    opened.set(item.id, pending);
  }
  return pending;
}

/** Deletes every readable copy (relock, launch, sign-out). */
export function closeAllEvidence() {
  opened.clear();
  try {
    const dir = openedDir();
    if (dir.exists) dir.delete();
  } catch {
    // Retried at the next relock or launch.
  }
  openedListeners.forEach((listener) => listener());
}

/** Called when copies are closed, so screens open them again if needed. */
export function subscribeClosed(listener: () => void) {
  openedListeners.add(listener);
  return () => {
    openedListeners.delete(listener);
  };
}

/**
 * The readable URI of one piece of evidence, or null while it's being
 * decrypted (show the item's skeleton) or if it can't be opened.
 */
export function useEvidenceFile(item: VaultItem | null | undefined) {
  const [state, setState] = useState<{ id: string; uri: string | null; failed: boolean } | null>(null);
  const [epoch, setEpoch] = useState(0);
  const id = item?.id ?? null;
  const uri = item?.uri ?? null;

  useEffect(() => subscribeClosed(() => setEpoch((n) => n + 1)), []);

  useEffect(() => {
    if (!item) return;
    let alive = true;
    openEvidence(item).then(
      (opened) => alive && setState({ id: item.id, uri: opened, failed: false }),
      () => alive && setState({ id: item.id, uri: null, failed: true }),
    );
    return () => {
      alive = false;
    };
    // The item is identified by its id and file; other fields follow them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, uri, epoch]);

  const current = state && state.id === id ? state : null;
  return {
    uri: current?.uri ?? null,
    failed: current?.failed ?? false,
  };
}
