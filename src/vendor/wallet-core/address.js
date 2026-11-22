// Addresses, and the two forms of them.
//
// An address is [version byte 1] || the first 20 bytes of a domain-separated
// hash of the public key. Those 20 bytes ARE the EVM address, so every account
// has a native `wsk1...` form and an `0x...` form that name the same account.
// Neither is a conversion in any meaningful sense; they are two renderings of
// the same bytes.

import { sha256 } from '@noble/hashes/sha2';
import { encode as bech32Encode, decode as bech32Decode } from './bech32.js';

const ADDRESS_DOMAIN = new TextEncoder().encode('MNA/address/v1');
export const HRP = 'wsk';
export const LEGACY_HRP = 'mna';
const ACCEPTED_HRPS = new Set([HRP, LEGACY_HRP]);

const hex = (b) => [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s) =>
  Uint8Array.from(s.replace(/^0x/i, '').match(/../g)?.map((x) => parseInt(x, 16)) ?? []);

/// The domain tag is what stops a hash computed for some other purpose from
/// being a valid address.
export function addressOf(publicKey) {
  const digest = sha256(new Uint8Array([...ADDRESS_DOMAIN, ...publicKey]));
  return bech32Encode(HRP, new Uint8Array([1, ...digest.slice(0, 20)]));
}

function decodeNative(address) {
  const decoded = bech32Decode(String(address));
  if (!ACCEPTED_HRPS.has(decoded.hrp)) throw new Error(`unsupported Intertrain address prefix: ${decoded.hrp}`);
  if (decoded.bytes.length !== 21 || decoded.bytes[0] !== 1) throw new Error(`invalid Intertrain address payload: ${address}`);
  return decoded;
}

export function addressBytes(address) {
  return decodeNative(address).bytes;
}

/// Re-encode either accepted native spelling using the canonical WSK prefix.
export function canonicalizeNative(address) {
  return bech32Encode(HRP, decodeNative(address).bytes);
}

/// Native form to its 0x rendering.
export function toEvm(address) {
  return `0x${hex(addressBytes(address).slice(1))}`;
}

/// 0x rendering back to native form.
export function fromEvm(evm) {
  const bytes = unhex(evm);
  if (bytes.length !== 20) throw new Error(`not a 20-byte address: ${evm}`);
  return bech32Encode(HRP, new Uint8Array([1, ...bytes]));
}

export function isNative(value) {
  try {
    decodeNative(String(value));
    return true;
  } catch {
    return false;
  }
}

export const isEvm = (value) => /^0x[0-9a-fA-F]{40}$/.test(String(value ?? '').trim());

/// Accept either form anywhere a user types an address, and return the native
/// one. Rejecting a perfectly valid 0x address because a field wanted bech32m
/// is a papercut with no upside -- they name the same account.
export function normalize(value) {
  const text = String(value ?? '').trim();
  if (isEvm(text)) return fromEvm(text);
  if (isNative(text)) return canonicalizeNative(text);
  throw new Error(`not an Intertrain address: ${text}`);
}

export function tryNormalize(value) {
  try {
    return normalize(value);
  } catch {
    return null;
  }
}

/// A stable textual identity for local storage keys and application caches.
///
/// The canonical WSK spelling is already lowercase and deterministic, so it
/// is safe to use as a key. Keeping this helper next to the decoder prevents
/// callers from accidentally keying storage by the legacy `mna1…` spelling.
export function canonicalAddressKey(value) {
  return normalize(value);
}

/// Compare address payloads, not their human-readable prefixes.
///
/// This is intentionally stricter than comparing strings: `mna1…`, `wsk1…`,
/// and the corresponding `0x…` value are the same account.
export function sameAddress(left, right) {
  const a = addressBytes(normalize(left));
  const b = addressBytes(normalize(right));
  return a.length === b.length && a.every((byte, index) => byte === b[index]);
}
