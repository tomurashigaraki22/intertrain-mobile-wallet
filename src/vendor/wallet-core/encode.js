// The canonical encoding of a transfer, as the node hashes it.
//
// Only transfers need this. Token and swap operations have a `_prepare` method
// that returns the exact bytes to sign, which is better -- one implementation
// of the encoding, on the node. Transfers have no such method, so this mirrors
// it, and `transfer` verifies the result before broadcasting rather than
// trusting that the mirror is still accurate.

import { addressBytes as decodeAddress } from './address.js';

const enc = new TextEncoder();

/// postcard varint: seven bits per byte, high bit marks continuation.
export function varint(value) {
  let v = BigInt(value);
  const out = [];
  while (v >= 0x80n) {
    out.push(Number((v & 0x7fn) | 0x80n));
    v >>= 7n;
  }
  out.push(Number(v));
  return out;
}

export const lenPrefixed = (text) => {
  const bytes = enc.encode(text ?? '');
  return [...varint(bytes.length), ...bytes];
};

export const addressBytes = (address) => [...decodeAddress(address)];

export function transferBytes({ chainId, from, to, nonce, amount, fee, publicKey, memo }) {
  return new Uint8Array([
    1, // version
    ...lenPrefixed(chainId),
    ...varint(nonce),
    ...addressBytes(from),
    ...addressBytes(to),
    ...varint(amount),
    ...varint(fee),
    ...publicKey,
    ...lenPrefixed(memo ?? ''),
  ]);
}

/// Whole units to base units, given decimals.
///
/// The CLI takes human amounts everywhere. Asking someone to multiply by the
/// decimals themselves is how a transfer ends up a million times off, in a
/// command that cannot be taken back.
export function toBase(text, decimals) {
  const [whole, frac = ''] = String(text).trim().split('.');
  if (!/^\d+$/.test(whole || '0') || !/^\d*$/.test(frac)) {
    throw new Error(`not a number: ${text}`);
  }
  if (frac.length > decimals) {
    throw new Error(`${text} is finer than ${decimals} decimals can represent`);
  }
  return BigInt(whole || '0') * 10n ** BigInt(decimals)
    + BigInt((frac + '0'.repeat(decimals)).slice(0, decimals) || '0');
}

export function fromBase(raw, decimals) {
  const v = BigInt(raw ?? 0);
  if (!decimals) return v.toString();
  const base = 10n ** BigInt(decimals);
  const frac = (v % base).toString().padStart(decimals, '0').replace(/0+$/, '');
  return frac ? `${v / base}.${frac}` : `${v / base}`;
}
