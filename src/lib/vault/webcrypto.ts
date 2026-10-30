import type { Aead } from "@/lib/vault/format";

// AES-256-GCM through Web Crypto: the server's implementation (Node and
// any standard runtime) and the tests'. The app uses expo-crypto instead
// (src/lib/vault/device.ts), which reads and writes the same bytes.

type SubtleKey = Awaited<ReturnType<SubtleCrypto["importKey"]>>;

const subtle = () => globalThis.crypto.subtle;

export const webAead: Aead<SubtleKey> = {
  importKey: (bytes) =>
    subtle().importKey("raw", bytes as BufferSource, "AES-GCM", false, [
      "encrypt",
      "decrypt",
    ]),
  async seal(key, nonce, plaintext, aad) {
    return new Uint8Array(
      await subtle().encrypt(
        {
          name: "AES-GCM",
          iv: nonce as BufferSource,
          additionalData: aad as BufferSource,
          tagLength: 128,
        },
        key,
        plaintext as BufferSource,
      ),
    );
  },
  async open(key, nonce, sealed, aad) {
    return new Uint8Array(
      await subtle().decrypt(
        {
          name: "AES-GCM",
          iv: nonce as BufferSource,
          additionalData: aad as BufferSource,
          tagLength: 128,
        },
        key,
        sealed as BufferSource,
      ),
    );
  },
};

export const randomBytes = (n: number) =>
  globalThis.crypto.getRandomValues(new Uint8Array(n));
