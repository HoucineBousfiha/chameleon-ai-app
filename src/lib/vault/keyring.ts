import { argon2idAsync } from "@noble/hashes/argon2.js";

import {
  contexts,
  fromBase64,
  KEY_BYTES,
  openValue,
  sealValue,
  toBase64,
  VaultError,
  type Aead,
} from "@/lib/vault/format";

// The keyring and its passphrase backup, shared by the app and the server
// (which only stores the sealed backup and can't open it). No React Native
// imports.
//
// Keys:
// - data key (DEK): one per evidence file, random, never stored in clear;
// - master key: random, kept in the device's keychain; seals each DEK
//   ("wrapped key", stored beside the file on the device and the server);
// - keyring: every master key this person's evidence may use (a new device
//   adds its own; a restored backup brings the old ones), by key id;
// - backup: the keyring sealed with a key derived from the person's
//   passphrase (Argon2id). Stored with their account; useless without the
//   passphrase, which never leaves the device.

export type Keyring = {
  version: 1;
  /** Key id that seals new evidence. */
  current: string;
  /** Key id → master key (base64). */
  keys: Record<string, string>;
};

export type KdfParams = {
  algorithm: "argon2id";
  /** Memory in KiB, passes, lanes (RFC 9106). */
  memoryKib: number;
  passes: number;
  parallelism: number;
  /** base64, 16 bytes. */
  salt: string;
};

export type KeyBackup = {
  version: 1;
  kdf: KdfParams;
  /** base64: nonce | sealed keyring JSON | tag. */
  sealed: string;
  /** Key ids inside, so a device knows whether it needs to restore. */
  keyIds: string[];
};

/** OWASP minimum for Argon2id; stored per backup so it can be raised later. */
export const DEFAULT_KDF = { memoryKib: 19_456, passes: 2, parallelism: 1 };
export const MIN_PASSPHRASE_LENGTH = 12;
const KEY_ID = /^[0-9a-f]{16}$/;

const hex = (bytes: Uint8Array) =>
  [...bytes].map((b) => b.toString(16).padStart(2, "0")).join("");

export const newKeyId = (random: Uint8Array) => {
  if (random.length !== 8) throw new VaultError("bad_key");
  return hex(random);
};

export function isKeyring(v: unknown): v is Keyring {
  if (typeof v !== "object" || v === null) return false;
  const k = v as Record<string, unknown>;
  if (k.version !== 1 || typeof k.current !== "string") return false;
  if (typeof k.keys !== "object" || k.keys === null) return false;
  const entries = Object.entries(k.keys as Record<string, unknown>);
  return (
    entries.length > 0 &&
    entries.every(
      ([id, key]) =>
        KEY_ID.test(id) &&
        typeof key === "string" &&
        fromBase64(key).length === KEY_BYTES,
    ) &&
    (k.keys as Record<string, unknown>)[k.current] !== undefined
  );
}

export function isKeyBackup(v: unknown): v is KeyBackup {
  if (typeof v !== "object" || v === null) return false;
  const b = v as Record<string, unknown>;
  const kdf = b.kdf as Record<string, unknown> | undefined;
  return (
    b.version === 1 &&
    typeof b.sealed === "string" &&
    b.sealed.length < 20_000 &&
    Array.isArray(b.keyIds) &&
    b.keyIds.length > 0 &&
    b.keyIds.length <= 50 &&
    b.keyIds.every((id) => typeof id === "string" && KEY_ID.test(id)) &&
    !!kdf &&
    kdf.algorithm === "argon2id" &&
    Number.isInteger(kdf.memoryKib) &&
    (kdf.memoryKib as number) >= 8192 &&
    (kdf.memoryKib as number) <= 1_048_576 &&
    Number.isInteger(kdf.passes) &&
    (kdf.passes as number) >= 1 &&
    (kdf.passes as number) <= 20 &&
    Number.isInteger(kdf.parallelism) &&
    (kdf.parallelism as number) >= 1 &&
    (kdf.parallelism as number) <= 8 &&
    typeof kdf.salt === "string" &&
    fromBase64(kdf.salt).length === 16
  );
}

/** Two keyrings as one; `prefer` decides which key seals new evidence. */
export function mergeKeyrings(prefer: Keyring, other: Keyring): Keyring {
  return {
    version: 1,
    current: prefer.current,
    keys: { ...other.keys, ...prefer.keys },
  };
}

async function deriveKey(passphrase: string, kdf: KdfParams, onProgress?: (p: number) => void) {
  return argon2idAsync(passphrase.normalize("NFKC"), fromBase64(kdf.salt), {
    m: kdf.memoryKib,
    t: kdf.passes,
    p: kdf.parallelism,
    dkLen: KEY_BYTES,
    // Yield to the UI every few milliseconds on the device.
    asyncTick: 10,
    onProgress,
  });
}

export async function sealKeyring<K>(options: {
  aead: Aead<K>;
  keyring: Keyring;
  passphrase: string;
  userId: string;
  salt: Uint8Array;
  nonce: Uint8Array;
  params?: typeof DEFAULT_KDF;
  onProgress?: (fraction: number) => void;
}): Promise<KeyBackup> {
  if (options.passphrase.length < MIN_PASSPHRASE_LENGTH) {
    throw new VaultError("bad_key");
  }
  const kdf: KdfParams = {
    algorithm: "argon2id",
    ...(options.params ?? DEFAULT_KDF),
    salt: toBase64(options.salt),
  };
  const kek = await deriveKey(options.passphrase, kdf, options.onProgress);
  const sealed = await sealValue(
    options.aead,
    kek,
    options.nonce,
    new TextEncoder().encode(JSON.stringify(options.keyring)),
    contexts.backup(options.userId),
  );
  kek.fill(0);
  return {
    version: 1,
    kdf,
    sealed: toBase64(sealed),
    keyIds: Object.keys(options.keyring.keys).sort(),
  };
}

/** Throws VaultError("authentication_failed") for a wrong passphrase. */
export async function openKeyring<K>(options: {
  aead: Aead<K>;
  backup: KeyBackup;
  passphrase: string;
  userId: string;
  onProgress?: (fraction: number) => void;
}): Promise<Keyring> {
  const kek = await deriveKey(options.passphrase, options.backup.kdf, options.onProgress);
  try {
    const json = await openValue(
      options.aead,
      kek,
      fromBase64(options.backup.sealed),
      contexts.backup(options.userId),
    );
    const keyring: unknown = JSON.parse(new TextDecoder().decode(json));
    if (!isKeyring(keyring)) throw new VaultError("bad_key");
    return keyring;
  } finally {
    kek.fill(0);
  }
}

/** Seals a file's data key with the current master key. */
export async function wrapDataKey<K>(
  aead: Aead<K>,
  keyring: Keyring,
  dataKey: Uint8Array,
  evidenceId: string,
  nonce: Uint8Array,
): Promise<{ keyId: string; wrappedKey: string }> {
  const master = fromBase64(keyring.keys[keyring.current]);
  const sealed = await sealValue(aead, master, nonce, dataKey, contexts.dataKey(evidenceId));
  return { keyId: keyring.current, wrappedKey: toBase64(sealed) };
}

/** Opens a wrapped data key; "bad_key" when its master key isn't here. */
export async function unwrapDataKey<K>(
  aead: Aead<K>,
  keyring: Keyring,
  wrapped: { keyId: string; wrappedKey: string },
  evidenceId: string,
): Promise<Uint8Array> {
  const master = keyring.keys[wrapped.keyId];
  if (!master) throw new VaultError("bad_key");
  const key = await openValue(
    aead,
    fromBase64(master),
    fromBase64(wrapped.wrappedKey),
    contexts.dataKey(evidenceId),
  );
  if (key.length !== KEY_BYTES) throw new VaultError("bad_key");
  return key;
}
