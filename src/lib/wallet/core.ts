import '@/lib/polyfills';
import { getRandomValues } from 'expo-crypto';
import { entropyToMnemonic } from '@scure/bip39';
import { wordlist } from '@scure/bip39/wordlists/english';
import { Client, Wallet, fromMnemonic, isValidMnemonic, newMnemonic, setRandomSource, tryNormalize, fromBase, toBase } from '@/vendor/sdk/index.js';

/**
 * Keys are only ever made from the operating system's secure random source. If that source is missing the app
 * refuses to make a wallet rather than quietly using something weaker.
 */
setRandomSource((n: number) => {
  if (typeof getRandomValues !== 'function') throw new Error('No secure random source on this device.');
  const out = getRandomValues(new Uint8Array(n));
  // a broken source that returns zeros must never become a wallet
  if (n >= 16 && out.every((b) => b === 0)) throw new Error('The secure random source returned no randomness.');
  return out;
});

export const client = new Client('mainnet', { timeout: 20000, fetch: (input: any, init?: any) => globalThis.fetch(input, init) });
export const EXPLORER = 'https://explorer.intertrain.online';
export const NAMES_API = 'https://intertrain.worldstreetgold.com/api/names';
export const INDEXER = 'https://dex.intertrain.online/api-indexer';
export const KESP_API = 'https://crypto-backend.worldstreetgold.com/v1/kesp';
export const DECIMALS = 6;

export { Wallet, fromMnemonic, isValidMnemonic, newMnemonic, tryNormalize, fromBase, toBase };

/** 24 words, the same format and derivation as the web wallet, so one phrase opens the same wallet on both. */
export function makeMnemonic(): string {
  // 256 bits straight from the OS generator -> 24 words. Same result as BIP-39 generateMnemonic(wordlist, 256),
  // without depending on a browser-style crypto global that React Native does not have.
  const entropy = getRandomValues(new Uint8Array(32));
  if (entropy.every((b) => b === 0)) throw new Error('The secure random source returned no randomness.');
  const phrase = entropyToMnemonic(entropy, wordlist);
  if (phrase.split(' ').length !== 24 || !isValidMnemonic(phrase)) throw new Error('Could not make a valid secret phrase.');
  return phrase;
}
export const cleanPhrase = (s: string) => s.trim().toLowerCase().replace(/[^a-z\s]/g, ' ').split(/\s+/).filter(Boolean).join(' ');
export const openWallet = (mnemonic: string) => new Wallet(fromMnemonic(mnemonic), client);
export const short = (a: string, h = 8, t = 6) => (a && a.length > h + t + 1 ? `${a.slice(0, h)}…${a.slice(-t)}` : a || '');
