// An ed25519 keypair, with no idea where it is stored.
//
// Storage is the host's problem: a file on Node, the Keychain on iOS, a sealed
// blob in localStorage on the web. Keeping that out of here is what lets the
// same key handling run in all three.

import * as ed from '@noble/ed25519';
import { sha512 } from '@noble/hashes/sha2';
import { addressOf, toEvm } from './address.js';
import { deriveSecret, newMnemonic } from './mnemonic.js';
import { randomBytes } from './random.js';

// noble needs a sync sha512 to sign without awaiting.
ed.etc.sha512Sync = (...m) => sha512(ed.etc.concatBytes(...m));

export function fromSecret(secret) {
  const key = secret instanceof Uint8Array ? secret : Uint8Array.from(secret);
  if (key.length !== 32) throw new Error(`secret must be 32 bytes, got ${key.length}`);
  const publicKey = ed.getPublicKey(key);
  const address = addressOf(publicKey);
  return {
    secret: key,
    publicKey,
    address,
    evmAddress: toEvm(address),
    sign: (bytes) => ed.sign(bytes, key),
  };
}

export const fromMnemonic = (phrase) => fromSecret(deriveSecret(phrase));

/// A fresh account, and the phrase that restores it. The phrase is returned
/// once and never again -- nothing here writes it down.
export function generate() {
  const mnemonic = newMnemonic();
  return { mnemonic, keypair: fromMnemonic(mnemonic) };
}

/// A keypair from raw entropy, for callers that do not want a phrase.
export const generateRaw = () => fromSecret(randomBytes(32));

/// The 64-byte secret||public array `solana-keygen` writes, so a file written
/// by one tool is recognisable to the other.
export const toBytes = (keypair) => [...keypair.secret, ...keypair.publicKey];

export function fromBytes(input) {
  const bytes = Uint8Array.from(input);
  if (bytes.length !== 64 && bytes.length !== 32) {
    throw new Error(`not a keypair: expected 32 or 64 bytes, got ${bytes.length}`);
  }
  return fromSecret(bytes.slice(0, 32));
}

export const verify = (signature, message, publicKey) => ed.verify(signature, message, publicKey);
