// SLIP-0010 hardened derivation over ed25519, synchronously.
//
// The web wallet does this against crypto.subtle, which makes derivation async
// and makes this file unusable under Hermes, where subtle does not exist. The
// pure-JS HMAC is the same function, so the results are byte-identical -- it is
// only the await that goes away, and with it a class of race in the UI layer.

import { hmac } from '@noble/hashes/hmac';
import { sha512 } from '@noble/hashes/sha2';
import { generateMnemonic, mnemonicToSeedSync, validateMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';

const ED25519_SEED = new TextEncoder().encode('ed25519 seed');
const HARDENED = 0x80000000;

/// Intertrain's derivation path. Kept identical to the web wallet's: a phrase
/// written down on one must restore the same account on the other.
export const NATIVE_PATH = [44, 9999, 0, 0, 0];
export const SOLANA_PATH = [501, 0, 0, 0];

function derivePath(mnemonic, path) {
  const seed = mnemonicToSeedSync(mnemonic, '');
  let I = hmac(sha512, ED25519_SEED, seed);
  let key = I.slice(0, 32);
  let cc = I.slice(32);
  for (const n of path) {
    const index = n + HARDENED;
    I = hmac(
      sha512,
      cc,
      new Uint8Array([0, ...key, index >>> 24, (index >>> 16) & 255, (index >>> 8) & 255, index & 255])
    );
    key = I.slice(0, 32);
    cc = I.slice(32);
  }
  return key;
}

export const deriveSecret = (mnemonic) => derivePath(mnemonic, NATIVE_PATH);
export const deriveSolanaSeed = (mnemonic) => derivePath(mnemonic, SOLANA_PATH);

/// 24 words. 12 is the common default elsewhere; this matches what the web
/// wallet already generates, so a phrase from either is the right length for
/// the other.
export const newMnemonic = () => generateMnemonic(wordlist, 256);

export const isValidMnemonic = (phrase) => validateMnemonic(String(phrase ?? '').trim(), wordlist);
