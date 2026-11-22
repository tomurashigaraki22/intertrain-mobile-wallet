// Randomness is injected, not imported.
//
// This package has to run in a browser, in Node, and under Hermes, and those
// three disagree about which crypto globals exist. Reaching for one directly is
// what broke CLI keygen the first time it ran: @noble/ed25519 went looking for
// WebCrypto on a Node 18 build that did not have it on globalThis, and key
// generation died with "cannot read getRandomValues". So the host supplies the
// source and this package never guesses.

let source = (n) => {
  const webcrypto = globalThis.crypto;
  if (!webcrypto?.getRandomValues) {
    throw new Error(
      'no secure random source. Call setRandomSource() with one:\n' +
        "  Node   -> import { randomBytes } from 'node:crypto'\n" +
        "  Expo   -> import { getRandomValues } from 'expo-crypto'"
    );
  }
  return webcrypto.getRandomValues(new Uint8Array(n));
};

/// `fn(n)` must return n cryptographically secure random bytes.
export function setRandomSource(fn) {
  source = fn;
}

export function randomBytes(n) {
  const out = source(n);
  if (!(out instanceof Uint8Array) || out.length !== n) {
    throw new Error(`random source returned ${out?.length} bytes, expected ${n}`);
  }
  return out;
}
