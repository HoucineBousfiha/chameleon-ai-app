/// <reference types="node" />
import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  bytesReader,
  concatBytes,
  decryptStream,
  encryptedSize,
  encryptStream,
  fromBase64,
  HEADER_BYTES,
  TAG_BYTES,
  toBase64,
  VaultError,
} from "@/lib/vault/format";
import {
  isKeyBackup,
  mergeKeyrings,
  openKeyring,
  sealKeyring,
  unwrapDataKey,
  wrapDataKey,
  type Keyring,
} from "@/lib/vault/keyring";
import { randomBytes, webAead } from "@/lib/vault/webcrypto";

// The evidence format and keys, with Web Crypto (the server's AES). The
// device's expo-crypto AES writes the same bytes; these tests pin them.

const FILE = "6f1e2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b";
const OTHER = "11111111-2222-4333-8444-555555555555";
const CHUNK = 64;

async function encrypt(plain: Uint8Array, key = randomBytes(32), fileId = FILE) {
  const out: Uint8Array[] = [];
  await encryptStream({
    aead: webAead,
    key,
    fileId,
    plaintextBytes: plain.length,
    noncePrefix: randomBytes(7),
    read: bytesReader(plain),
    write: async (b) => void out.push(b.slice()),
    chunkBytes: CHUNK,
  });
  return { key, sealed: concatBytes(...out) };
}

async function decrypt(sealed: Uint8Array, key: Uint8Array, fileId = FILE) {
  const out: Uint8Array[] = [];
  await decryptStream({
    aead: webAead,
    key,
    expectFileId: fileId,
    read: bytesReader(sealed),
    write: async (b) => void out.push(b.slice()),
  });
  return concatBytes(...out);
}

const rejects = (promise: Promise<unknown>, reason: VaultError["reason"]) =>
  assert.rejects(promise, (e) => e instanceof VaultError && e.reason === reason);

describe("encrypted evidence format", () => {
  it("round-trips any size, including chunk boundaries and empty files", async () => {
    for (const size of [0, 1, CHUNK - 1, CHUNK, CHUNK + 1, CHUNK * 3, 1000]) {
      const plain = randomBytes(size);
      const { key, sealed } = await encrypt(plain);
      assert.equal(sealed.length, encryptedSize(size, CHUNK), `size ${size}`);
      assert.deepEqual(await decrypt(sealed, key), plain);
    }
  });

  it("hides the content: no plaintext run survives, and each file differs", async () => {
    const plain = new TextEncoder().encode("the same secret video bytes ".repeat(20));
    const key = randomBytes(32);
    const a = (await encrypt(plain, key)).sealed;
    const b = (await encrypt(plain, key)).sealed;
    assert.notDeepEqual(a.subarray(HEADER_BYTES), b.subarray(HEADER_BYTES));
    const text = new TextDecoder("latin1").decode(a);
    assert.equal(text.includes("secret video"), false);
  });

  it("rejects a wrong key, a flipped bit, and a header edit", async () => {
    const { key, sealed } = await encrypt(randomBytes(200));
    await rejects(decrypt(sealed, randomBytes(32)), "authentication_failed");
    const flipped = sealed.slice();
    flipped[HEADER_BYTES + 5] ^= 1;
    await rejects(decrypt(flipped, key), "authentication_failed");
    // A different declared size changes the header every chunk authenticates.
    const resized = sealed.slice();
    resized[19] ^= 1;
    await assert.rejects(decrypt(resized, key), VaultError);
  });

  it("detects truncation, reordering, extra bytes and swapped files", async () => {
    const { key, sealed } = await encrypt(randomBytes(CHUNK * 3));
    const unit = CHUNK + TAG_BYTES;
    await rejects(decrypt(sealed.subarray(0, HEADER_BYTES + unit * 2), key), "truncated");
    const swapped = concatBytes(
      sealed.subarray(0, HEADER_BYTES),
      sealed.subarray(HEADER_BYTES + unit, HEADER_BYTES + unit * 2),
      sealed.subarray(HEADER_BYTES, HEADER_BYTES + unit),
      sealed.subarray(HEADER_BYTES + unit * 2),
    );
    await rejects(decrypt(swapped, key), "authentication_failed");
    await rejects(decrypt(concatBytes(sealed, new Uint8Array([0])), key), "trailing_data");
    await rejects(decrypt(sealed, key, OTHER), "authentication_failed");
  });

  it("refuses a source that changes size while being encrypted", async () => {
    await rejects(
      encryptStream({
        aead: webAead,
        key: randomBytes(32),
        fileId: FILE,
        plaintextBytes: 100,
        noncePrefix: randomBytes(7),
        read: bytesReader(randomBytes(80)),
        write: async () => {},
        chunkBytes: CHUNK,
      }),
      "size_mismatch",
    );
  });

  it("encodes base64 like the platform does", () => {
    for (const n of [0, 1, 2, 3, 31, 32, 33]) {
      const bytes = randomBytes(n);
      assert.equal(toBase64(bytes), Buffer.from(bytes).toString("base64"));
      assert.deepEqual(fromBase64(toBase64(bytes)), bytes);
    }
  });
});

describe("keys", () => {
  const keyring = (id: string): Keyring => ({
    version: 1,
    current: id,
    keys: { [id]: toBase64(randomBytes(32)) },
  });

  it("wraps a data key to its evidence and its master key only", async () => {
    const ring = keyring("0123456789abcdef");
    const dek = randomBytes(32);
    const wrapped = await wrapDataKey(webAead, ring, dek, FILE, randomBytes(12));
    assert.deepEqual(await unwrapDataKey(webAead, ring, wrapped, FILE), dek);
    await rejects(unwrapDataKey(webAead, ring, wrapped, OTHER), "authentication_failed");
    await rejects(unwrapDataKey(webAead, keyring("fedcba9876543210"), wrapped, FILE), "bad_key");
  });

  it("backs up the keyring under a passphrase, for its owner only", async () => {
    const ring = mergeKeyrings(keyring("0123456789abcdef"), keyring("fedcba9876543210"));
    const params = { memoryKib: 8192, passes: 1, parallelism: 1 };
    const backup = await sealKeyring({
      aead: webAead,
      keyring: ring,
      passphrase: "a long passphrase for tests",
      userId: "user_alice",
      salt: randomBytes(16),
      nonce: randomBytes(12),
      params,
    });
    assert.ok(isKeyBackup(backup));
    assert.deepEqual(backup.keyIds, ["0123456789abcdef", "fedcba9876543210"]);
    assert.equal(JSON.stringify(backup).includes(ring.keys[ring.current]), false);
    assert.deepEqual(
      await openKeyring({ aead: webAead, backup, passphrase: "a long passphrase for tests", userId: "user_alice" }),
      ring,
    );
    await rejects(
      openKeyring({ aead: webAead, backup, passphrase: "the wrong passphrase", userId: "user_alice" }),
      "authentication_failed",
    );
    // Someone else's account can't use it, even with the passphrase.
    await rejects(
      openKeyring({ aead: webAead, backup, passphrase: "a long passphrase for tests", userId: "user_mallory" }),
      "authentication_failed",
    );
    await rejects(
      sealKeyring({ aead: webAead, keyring: ring, passphrase: "short", userId: "u", salt: randomBytes(16), nonce: randomBytes(12), params }),
      "bad_key",
    );
  });

  it("normalises the passphrase so the same words always unlock", async () => {
    const ring = keyring("0123456789abcdef");
    const params = { memoryKib: 8192, passes: 1, parallelism: 1 };
    const composed = "mot de passe très long";
    const decomposed = composed.normalize("NFD");
    const backup = await sealKeyring({ aead: webAead, keyring: ring, passphrase: composed, userId: "u", salt: randomBytes(16), nonce: randomBytes(12), params });
    assert.deepEqual(await openKeyring({ aead: webAead, backup, passphrase: decomposed, userId: "u" }), ring);
  });
});
