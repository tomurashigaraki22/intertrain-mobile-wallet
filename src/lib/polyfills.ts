import { getRandomValues } from 'expo-crypto';

/**
 * React Native has no browser `crypto` global, but the BIP-39 and noble libraries look for
 * `crypto.getRandomValues`. Provide it from the operating system's secure generator (expo-crypto), and only if the
 * platform has not already. Imported first, before anything that might generate keys.
 */
const g = globalThis as unknown as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } };
const secure = (a: Uint8Array) => {
  const out = getRandomValues(a);
  if (a.length >= 16 && out.every((b) => b === 0)) throw new Error('The secure random source returned no randomness.');
  return out;
};
if (!g.crypto || typeof g.crypto.getRandomValues !== 'function') {
  // define the whole object, so a read-only or partial built-in crypto cannot leave getRandomValues missing
  try { Object.defineProperty(globalThis, 'crypto', { value: { ...(g.crypto ?? {}), getRandomValues: secure }, configurable: true, writable: true }); }
  catch { /* the app's own key code does not rely on this global */ }
}
