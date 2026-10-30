// CHEV1: Chameleon encrypted evidence, the one format evidence has on the
// device and in storage. Shared by the app (native AES) and the server
// (Node crypto) through the Aead interface, so both read and write exactly
// the same bytes. No React Native imports.
//
// Each file has its own random 256-bit data key (DEK). The plaintext is
// cut into chunks; each chunk is sealed with AES-256-GCM (STREAM
// construction, Hoang et al. 2015):
//
//   header (48 bytes)  = "CHEV" | version | algorithm | 0 0 | chunk size (u32)
//                        | plaintext size (u64) | file id (16) | nonce prefix (7)
//                        | 0 0 0 0 0
//   chunk i            = AES-256-GCM(DEK, nonce_i, chunk, aad = header)
//   nonce_i (12 bytes) = nonce prefix | i (u32) | 1 if last chunk else 0
//
// What this guarantees, beyond secrecy:
// - the header (sizes, file id) is authenticated by every chunk;
// - chunks can't be reordered (counter), dropped or cut off (last flag and
//   the authenticated plaintext size), or swapped between files (file id
//   and a random nonce prefix per file);
// - a file can be decrypted chunk by chunk, so a video never needs to sit
//   whole in memory.

export const MAGIC = [0x43, 0x48, 0x45, 0x56]; // "CHEV"
export const FORMAT_VERSION = 1;
export const ALGORITHM_AES_256_GCM = 1;
export const HEADER_BYTES = 48;
export const TAG_BYTES = 16;
export const NONCE_BYTES = 12;
export const KEY_BYTES = 32;
export const NONCE_PREFIX_BYTES = 7;
/** 1 MiB: small enough for memory, large enough that tags cost ~0.002%. */
export const DEFAULT_CHUNK_BYTES = 1024 * 1024;
const MAX_CHUNK_BYTES = 16 * 1024 * 1024;

/** The name evidence files carry once encrypted. */
export const ENCRYPTED_EXTENSION = "chv";
export const ENCRYPTION_SCHEME = "chev1" as const;
export type EncryptionScheme = typeof ENCRYPTION_SCHEME;

export class VaultError extends Error {
  constructor(
    readonly reason:
      | "bad_header"
      | "unsupported_version"
      | "authentication_failed"
      | "truncated"
      | "trailing_data"
      | "size_mismatch"
      | "bad_key",
  ) {
    super(`Encrypted evidence: ${reason}`);
    this.name = "VaultError";
  }
}

/**
 * AES-256-GCM, provided by the platform. `seal` returns ciphertext with the
 * 16-byte tag appended; `open` throws if the tag doesn't verify.
 */
export interface Aead<K = unknown> {
  importKey(bytes: Uint8Array): Promise<K>;
  seal(
    key: K,
    nonce: Uint8Array,
    plaintext: Uint8Array,
    aad: Uint8Array,
  ): Promise<Uint8Array>;
  open(
    key: K,
    nonce: Uint8Array,
    sealed: Uint8Array,
    aad: Uint8Array,
  ): Promise<Uint8Array>;
}

export type Header = {
  version: number;
  algorithm: number;
  chunkBytes: number;
  plaintextBytes: number;
  /** The evidence id, as 16 bytes. */
  fileId: Uint8Array;
  noncePrefix: Uint8Array;
};

// --- bytes ------------------------------------------------------------------

/** "0f1e…" UUID → 16 bytes. */
export function uuidBytes(id: string): Uint8Array {
  const hex = id.replace(/-/g, "").toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) throw new VaultError("bad_header");
  const out = new Uint8Array(16);
  for (let i = 0; i < 16; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

export function equalBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export function concatBytes(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

const utf8 = (text: string) => new TextEncoder().encode(text);

const BASE64 =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Standard base64 (Hermes has no Buffer; atob/btoa are latin1-only). */
export function toBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out +=
      BASE64[(n >> 18) & 63] +
      BASE64[(n >> 12) & 63] +
      (i + 1 < bytes.length ? BASE64[(n >> 6) & 63] : "=") +
      (i + 2 < bytes.length ? BASE64[n & 63] : "=");
  }
  return out;
}

export function fromBase64(text: string): Uint8Array {
  const clean = text.replace(/[\s=]/g, "");
  if (/[^A-Za-z0-9+/]/.test(clean)) throw new VaultError("bad_key");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0;
  let value = 0;
  let at = 0;
  for (const char of clean) {
    value = (value << 6) | BASE64.indexOf(char);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[at++] = (value >> bits) & 0xff;
    }
  }
  return out.subarray(0, at);
}

// --- header -----------------------------------------------------------------

export function encodeHeader(h: Header): Uint8Array {
  if (h.fileId.length !== 16 || h.noncePrefix.length !== NONCE_PREFIX_BYTES) {
    throw new VaultError("bad_header");
  }
  const out = new Uint8Array(HEADER_BYTES);
  const view = new DataView(out.buffer);
  out.set(MAGIC, 0);
  out[4] = h.version;
  out[5] = h.algorithm;
  view.setUint32(8, h.chunkBytes);
  view.setBigUint64(12, BigInt(h.plaintextBytes));
  out.set(h.fileId, 20);
  out.set(h.noncePrefix, 36);
  return out;
}

export function parseHeader(bytes: Uint8Array): Header {
  if (bytes.length < HEADER_BYTES) throw new VaultError("truncated");
  if (!MAGIC.every((b, i) => bytes[i] === b)) throw new VaultError("bad_header");
  const view = new DataView(bytes.buffer, bytes.byteOffset, HEADER_BYTES);
  const version = bytes[4];
  const algorithm = bytes[5];
  if (version !== FORMAT_VERSION || algorithm !== ALGORITHM_AES_256_GCM) {
    throw new VaultError("unsupported_version");
  }
  const chunkBytes = view.getUint32(8);
  const plaintextBytes = Number(view.getBigUint64(12));
  if (
    chunkBytes === 0 ||
    chunkBytes > MAX_CHUNK_BYTES ||
    !Number.isSafeInteger(plaintextBytes) ||
    bytes[6] !== 0 ||
    bytes[7] !== 0 ||
    bytes.subarray(43, HEADER_BYTES).some((b) => b !== 0)
  ) {
    throw new VaultError("bad_header");
  }
  return {
    version,
    algorithm,
    chunkBytes,
    plaintextBytes,
    fileId: bytes.slice(20, 36),
    noncePrefix: bytes.slice(36, 43),
  };
}

export function chunkCount(plaintextBytes: number, chunkBytes: number) {
  return Math.max(1, Math.ceil(plaintextBytes / chunkBytes));
}

/** Size of the encrypted file for a plaintext of this size. */
export function encryptedSize(
  plaintextBytes: number,
  chunkBytes = DEFAULT_CHUNK_BYTES,
) {
  return (
    HEADER_BYTES +
    plaintextBytes +
    chunkCount(plaintextBytes, chunkBytes) * TAG_BYTES
  );
}

export function chunkNonce(prefix: Uint8Array, index: number, last: boolean) {
  const nonce = new Uint8Array(NONCE_BYTES);
  nonce.set(prefix, 0);
  new DataView(nonce.buffer).setUint32(NONCE_PREFIX_BYTES, index);
  nonce[11] = last ? 1 : 0;
  return nonce;
}

// --- streaming ----------------------------------------------------------------

/** Reads up to n bytes; fewer (or none) only at the end of the input. */
export type Reader = (n: number) => Promise<Uint8Array>;
export type Writer = (bytes: Uint8Array) => Promise<void>;

/**
 * Encrypts `plaintextBytes` bytes from `read` into `write`. The caller
 * provides the random nonce prefix (platform randomness).
 */
export async function encryptStream<K>(options: {
  aead: Aead<K>;
  key: Uint8Array;
  fileId: string;
  plaintextBytes: number;
  noncePrefix: Uint8Array;
  read: Reader;
  write: Writer;
  chunkBytes?: number;
  onProgress?: (done: number) => void;
}): Promise<void> {
  if (options.key.length !== KEY_BYTES) throw new VaultError("bad_key");
  const chunkBytes = options.chunkBytes ?? DEFAULT_CHUNK_BYTES;
  const header = encodeHeader({
    version: FORMAT_VERSION,
    algorithm: ALGORITHM_AES_256_GCM,
    chunkBytes,
    plaintextBytes: options.plaintextBytes,
    fileId: uuidBytes(options.fileId),
    noncePrefix: options.noncePrefix,
  });
  const key = await options.aead.importKey(options.key);
  await options.write(header);
  const chunks = chunkCount(options.plaintextBytes, chunkBytes);
  let done = 0;
  for (let i = 0; i < chunks; i++) {
    const want = Math.min(chunkBytes, options.plaintextBytes - done);
    const chunk = want > 0 ? await options.read(want) : new Uint8Array(0);
    // The source changed size while being encrypted.
    if (chunk.length !== want) throw new VaultError("size_mismatch");
    const last = i === chunks - 1;
    await options.write(
      await options.aead.seal(
        key,
        chunkNonce(options.noncePrefix, i, last),
        chunk,
        header,
      ),
    );
    done += chunk.length;
    options.onProgress?.(done);
  }
  if ((await options.read(1)).length > 0) throw new VaultError("size_mismatch");
}

/**
 * Decrypts an encrypted stream into `write`, checking every chunk before
 * any of its bytes are written. `expectFileId` binds it to its evidence.
 */
export async function decryptStream<K>(options: {
  aead: Aead<K>;
  key: Uint8Array;
  expectFileId: string;
  read: Reader;
  write: Writer;
  onProgress?: (done: number, total: number) => void;
}): Promise<Header> {
  if (options.key.length !== KEY_BYTES) throw new VaultError("bad_key");
  const headerBytes = await options.read(HEADER_BYTES);
  const header = parseHeader(headerBytes);
  if (!equalBytes(header.fileId, uuidBytes(options.expectFileId))) {
    throw new VaultError("authentication_failed");
  }
  const key = await options.aead.importKey(options.key);
  const chunks = chunkCount(header.plaintextBytes, header.chunkBytes);
  let done = 0;
  for (let i = 0; i < chunks; i++) {
    const plain = Math.min(header.chunkBytes, header.plaintextBytes - done);
    const sealed = await options.read(plain + TAG_BYTES);
    if (sealed.length !== plain + TAG_BYTES) throw new VaultError("truncated");
    let chunk: Uint8Array;
    try {
      chunk = await options.aead.open(
        key,
        chunkNonce(header.noncePrefix, i, i === chunks - 1),
        sealed,
        headerBytes,
      );
    } catch {
      throw new VaultError("authentication_failed");
    }
    await options.write(chunk);
    done += chunk.length;
    options.onProgress?.(done, header.plaintextBytes);
  }
  if ((await options.read(1)).length > 0) throw new VaultError("trailing_data");
  return header;
}

/** Reader over bytes already in memory (server downloads, tests). */
export function bytesReader(bytes: Uint8Array): Reader {
  let at = 0;
  return async (n) => {
    const out = bytes.subarray(at, Math.min(bytes.length, at + n));
    at += out.length;
    return out;
  };
}

// --- small sealed values (keys, backups) ----------------------------------------

/**
 * One value sealed with AES-256-GCM: nonce | ciphertext | tag. `context`
 * names what it is and what it belongs to ("chev1-dek:<evidence id>"), so a
 * sealed value can't be passed off as another.
 */
export async function sealValue<K>(
  aead: Aead<K>,
  key: Uint8Array,
  nonce: Uint8Array,
  value: Uint8Array,
  context: string,
): Promise<Uint8Array> {
  if (nonce.length !== NONCE_BYTES) throw new VaultError("bad_key");
  const sealed = await aead.seal(await aead.importKey(key), nonce, value, utf8(context));
  return concatBytes(nonce, sealed);
}

export async function openValue<K>(
  aead: Aead<K>,
  key: Uint8Array,
  sealed: Uint8Array,
  context: string,
): Promise<Uint8Array> {
  if (sealed.length < NONCE_BYTES + TAG_BYTES) throw new VaultError("truncated");
  try {
    return await aead.open(
      await aead.importKey(key),
      sealed.subarray(0, NONCE_BYTES),
      sealed.subarray(NONCE_BYTES),
      utf8(context),
    );
  } catch {
    throw new VaultError("authentication_failed");
  }
}

/** Context strings: one per kind of sealed value. */
export const contexts = {
  dataKey: (evidenceId: string) => `chev1-dek:${evidenceId.toLowerCase()}`,
  backup: (userId: string) => `chev1-backup:${userId}`,
  grant: (incidentId: string, version: number, evidenceId: string) =>
    `chev1-grant:${incidentId}:${version}:${evidenceId.toLowerCase()}`,
};
