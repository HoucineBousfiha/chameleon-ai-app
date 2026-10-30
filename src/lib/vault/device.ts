import {
  aesDecryptAsync,
  aesEncryptAsync,
  AESEncryptionKey,
  AESSealedData,
  getRandomBytes,
} from "expo-crypto";

import { TAG_BYTES, type Aead } from "@/lib/vault/format";

// AES-256-GCM on the device: the platform's own implementation (CryptoKit
// on iOS, javax.crypto on Android) through expo-crypto. Same bytes as the
// server's Web Crypto (src/lib/vault/webcrypto.ts).

export const deviceAead: Aead<AESEncryptionKey> = {
  importKey: (bytes) => AESEncryptionKey.import(bytes),
  async seal(key, nonce, plaintext, aad) {
    const sealed = await aesEncryptAsync(plaintext, key, {
      nonce: { bytes: nonce },
      additionalData: aad,
    });
    return sealed.ciphertext({ includeTag: true });
  },
  async open(key, nonce, sealed, aad) {
    return aesDecryptAsync(
      AESSealedData.fromParts(nonce, sealed, TAG_BYTES),
      key,
      { additionalData: aad },
    );
  },
};

/** Cryptographically secure random bytes from the platform. */
export const randomBytes = (n: number) => getRandomBytes(n);
