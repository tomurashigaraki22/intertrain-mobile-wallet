// Password-sealed secrets: PBKDF2-SHA256 then AES-GCM-256.
//
// Kept byte-compatible with the web wallet's format so a vault exported from
// the browser opens on a phone and the reverse. Pure JS rather than WebCrypto
// for the same reason as everything else here.
//
// A warning about where to use it. 210,000 PBKDF2 rounds is deliberate on a
// desktop and painful under Hermes -- seconds of blocked JS thread per unlock.
// On a phone this should be reached for only on explicit export and import; the
// Keychain and Keystore already give hardware-backed protection at rest that a
// typed password cannot match.

import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha2';
import { gcm } from '@noble/ciphers/aes';
import { randomBytes } from './random.js';

export const KDF_ITERATIONS = 210000;

const enc = new TextEncoder();
const dec = new TextDecoder();

const b64 = (bytes) => {
  let s = '';
  for (const byte of bytes) s += String.fromCharCode(byte);
  // btoa is absent under Hermes, so this does not use it.
  return base64Encode(s);
};

const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function base64Encode(binary) {
  let out = '';
  for (let i = 0; i < binary.length; i += 3) {
    const a = binary.charCodeAt(i);
    const b = binary.charCodeAt(i + 1);
    const c = binary.charCodeAt(i + 2);
    const n = (a << 16) | ((isNaN(b) ? 0 : b) << 8) | (isNaN(c) ? 0 : c);
    out += B64_CHARS[(n >> 18) & 63] + B64_CHARS[(n >> 12) & 63];
    out += isNaN(b) ? '=' : B64_CHARS[(n >> 6) & 63];
    out += isNaN(c) ? '=' : B64_CHARS[n & 63];
  }
  return out;
}

function unb64(text) {
  const clean = String(text).replace(/[^A-Za-z0-9+/]/g, '');
  const out = [];
  for (let i = 0; i < clean.length; i += 4) {
    const n =
      (B64_CHARS.indexOf(clean[i]) << 18) |
      (B64_CHARS.indexOf(clean[i + 1]) << 12) |
      ((B64_CHARS.indexOf(clean[i + 2]) & 63) << 6) |
      (B64_CHARS.indexOf(clean[i + 3]) & 63);
    out.push((n >> 16) & 255);
    if (clean[i + 2] !== undefined) out.push((n >> 8) & 255);
    if (clean[i + 3] !== undefined) out.push(n & 255);
  }
  return Uint8Array.from(out);
}

const stretch = (password, salt) =>
  pbkdf2(sha256, enc.encode(password), salt, { c: KDF_ITERATIONS, dkLen: 32 });

export function seal(value, password) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const ct = gcm(stretch(password, salt), iv).encrypt(enc.encode(JSON.stringify(value)));
  return { salt: b64(salt), iv: b64(iv), ct: b64(ct) };
}

export function unseal(record, password) {
  const salt = unb64(record.salt);
  const iv = unb64(record.iv);
  let plain;
  try {
    plain = gcm(stretch(password, salt), iv).decrypt(unb64(record.ct));
  } catch {
    // GCM fails the same way for a wrong password and a corrupted blob, and
    // guessing between them in the message would be a lie either way.
    throw new Error('could not open the vault: wrong password, or the data is damaged');
  }
  return JSON.parse(dec.decode(plain));
}
