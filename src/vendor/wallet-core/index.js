// @intertrain-network/wallet-core
//
// Every operation Intertrain needs from a key, with no dependency on the
// platform it runs on: no fs, no fetch, no crypto.subtle, no React. The host
// supplies randomness and storage; this supplies the protocol.

export { setRandomSource, randomBytes } from './random.js';
export { encode as bech32Encode, decode as bech32Decode } from './bech32.js';
export {
  HRP, LEGACY_HRP, addressOf, addressBytes, canonicalizeNative, toEvm, fromEvm,
  isNative, isEvm, normalize, tryNormalize, canonicalAddressKey, sameAddress,
} from './address.js';
export {
  NATIVE_PATH, SOLANA_PATH, deriveSecret, deriveSolanaSeed,
  newMnemonic, isValidMnemonic,
} from './mnemonic.js';
export {
  fromSecret, fromMnemonic, generate, generateRaw,
  toBytes, fromBytes, verify,
} from './keypair.js';
export { varint, lenPrefixed, transferBytes, toBase, fromBase } from './encode.js';
export { seal, unseal, KDF_ITERATIONS } from './vault.js';

/// WSK is 6 decimals natively and 18 at the EVM boundary. The factor between
/// them is the single most common source of an amount being wrong by a
/// trillion, so it is named rather than written inline.
export const MNA_DECIMALS = 6; // legacy export name; keep for wire/API compatibility
export const WSK_DECIMALS = MNA_DECIMALS;
export const EVM_DECIMALS = 18;
export const EVM_SCALE = 10n ** 12n;
