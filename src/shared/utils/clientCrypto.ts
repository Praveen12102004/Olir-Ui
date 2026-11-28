/**
 * Client-side Zero-Knowledge AES-256-GCM encryption for PDFOLIR Ephemeral Burn-After-Download Shares.
 * The decryption key lives strictly inside the URL #fragment and is never sent to the server.
 */

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64u: string): Uint8Array {
  const normalized = b64u.trim().replace(/-/g, '+').replace(/_/g, '/');
  const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toBufferSource(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

function getSubtleCrypto(): SubtleCrypto {
  const cryptoApi = globalThis.crypto as Crypto | undefined;
  if (!cryptoApi?.subtle) {
    throw new Error('WebCrypto AES-GCM encryption is unavailable in this browser context.');
  }
  return cryptoApi.subtle;
}

export interface ClientEncryptedSharePayload {
  ciphertext: Uint8Array;
  ivB64: string;
  keyFragmentB64: string;
}

export async function encryptBytesZeroKnowledge(
  plaintext: Uint8Array,
): Promise<ClientEncryptedSharePayload> {
  const subtle = getSubtleCrypto();
  const aesKey = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const encryptedBuffer = await subtle.encrypt(
    { name: 'AES-GCM', iv: toBufferSource(iv) },
    aesKey,
    toBufferSource(plaintext),
  );
  const rawKey = new Uint8Array(await subtle.exportKey('raw', aesKey));
  return {
    ciphertext: new Uint8Array(encryptedBuffer),
    ivB64: toBase64Url(iv),
    keyFragmentB64: toBase64Url(rawKey),
  };
}

export async function decryptBytesZeroKnowledge(
  ciphertext: Uint8Array,
  ivB64: string,
  keyFragmentB64: string,
): Promise<Uint8Array> {
  const subtle = getSubtleCrypto();
  const keyBytes = fromBase64Url(keyFragmentB64);
  const ivBytes = fromBase64Url(ivB64);
  const aesKey = await subtle.importKey(
    'raw',
    toBufferSource(keyBytes),
    { name: 'AES-GCM' },
    false,
    ['decrypt'],
  );
  const decrypted = await subtle.decrypt(
    { name: 'AES-GCM', iv: toBufferSource(ivBytes) },
    aesKey,
    toBufferSource(ciphertext),
  );
  return new Uint8Array(decrypted);
}
