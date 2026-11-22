import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { pbkdf2 } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha2';
import { getRandomValues } from 'expo-crypto';

/**
 * What lives on the phone, and where. The recovery phrase goes in the Keychain / Android Keystore, available only
 * while the phone is unlocked and never synced to another device. The passcode is never stored, only a salted,
 * slow hash of it. On the web preview (development only) a localStorage stand-in is used so screens can be checked.
 */
const K = { phrase: 'intertrain.phrase', pin: 'intertrain.passcode', bio: 'intertrain.biometrics', name: 'intertrain.walletName', fails: 'intertrain.pinFails' } as const;
const SAFE = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
const web = Platform.OS === 'web';

async function get(key: string) { return web ? globalThis.localStorage?.getItem(key) ?? null : SecureStore.getItemAsync(key, SAFE); }
async function set(key: string, value: string) { if (web) globalThis.localStorage?.setItem(key, value); else await SecureStore.setItemAsync(key, value, SAFE); }
async function del(key: string) { if (web) globalThis.localStorage?.removeItem(key); else await SecureStore.deleteItemAsync(key, SAFE); }

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => Uint8Array.from(s.match(/../g) ?? [], (h) => parseInt(h, 16));
const ROUNDS = 25_000;
const hashPin = (pin: string, salt: Uint8Array) => hex(pbkdf2(sha256, new TextEncoder().encode(pin), salt, { c: ROUNDS, dkLen: 32 }));

export async function hasWallet() { return !!(await get(K.phrase)); }
export async function loadPhrase() { return get(K.phrase); }
export async function walletName() { return (await get(K.name)) || 'Main Wallet'; }
export async function biometricsOn() { return (await get(K.bio)) === '1'; }
export async function setBiometrics(on: boolean) { await set(K.bio, on ? '1' : '0'); }

export async function saveWallet(phrase: string, pin: string, biometrics: boolean) {
  const salt = getRandomValues(new Uint8Array(16));
  await set(K.pin, JSON.stringify({ v: 1, salt: hex(salt), hash: hashPin(pin, salt), rounds: ROUNDS }));
  await set(K.phrase, phrase);
  await set(K.bio, biometrics ? '1' : '0');
  await del(K.fails);
}

/** Wrong guesses slow down: after 5, each try waits longer. Nothing is ever wiped automatically. */
export async function checkPin(pin: string): Promise<{ ok: boolean; waitSeconds: number }> {
  const raw = await get(K.pin);
  if (!raw) return { ok: false, waitSeconds: 0 };
  const failState = JSON.parse((await get(K.fails)) || '{"n":0,"until":0}') as { n: number; until: number };
  const now = Date.now();
  if (failState.until > now) return { ok: false, waitSeconds: Math.ceil((failState.until - now) / 1000) };
  const rec = JSON.parse(raw) as { salt: string; hash: string };
  const ok = hashPin(pin, unhex(rec.salt)) === rec.hash;
  if (ok) { await del(K.fails); return { ok: true, waitSeconds: 0 }; }
  const n = failState.n + 1;
  const wait = n >= 5 ? Math.min(30 * 2 ** (n - 5), 3600) : 0;
  await set(K.fails, JSON.stringify({ n, until: wait ? now + wait * 1000 : 0 }));
  return { ok: false, waitSeconds: wait };
}

export async function removeWallet() { await Promise.all(Object.values(K).map(del)); }
