import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { openWallet, type Wallet } from './core';
import { biometricsOn, hasWallet, loadPhrase, removeWallet, saveWallet, walletName } from './storage';

export type Status = 'loading' | 'none' | 'locked' | 'unlocked';
export type Sent = { hash: string; to: string; amount: string; at: number };
type Session = {
  status: Status; wallet: Wallet | null; name: string; biometrics: boolean;
  /** the phrase being set up, held in memory only until the passcode is chosen */
  pending: { phrase: string | null; mode: 'create' | 'import' | null };
  setPending(phrase: string, mode: 'create' | 'import'): void;
  finish(pin: string, biometrics: boolean): Promise<void>;
  open(): Promise<void>;
  lock(): void;
  reset(): Promise<void>;
  recent: Sent[];
  addSent(s: Sent): void;
};

const Ctx = createContext<Session | null>(null);
const LOCK_AFTER_MS = 60_000;
const tick = () => new Promise((r) => setTimeout(r, 30)); // let a spinner paint before key derivation blocks the thread

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [name, setName] = useState('Main Wallet');
  const [biometrics, setBio] = useState(false);
  const [pending, setPendingState] = useState<Session['pending']>({ phrase: null, mode: null });
  const [recent, setRecent] = useState<Sent[]>([]);
  const away = useRef<number | null>(null);

  useEffect(() => {
    (async () => {
      const has = await hasWallet().catch(() => false);
      setName(await walletName().catch(() => 'Main Wallet'));
      setBio(await biometricsOn().catch(() => false));
      setStatus(has ? 'locked' : 'none');
    })();
  }, []);

  // lock again after a minute in the background
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') away.current = Date.now();
      if (s === 'active' && away.current && Date.now() - away.current > LOCK_AFTER_MS) { setWallet(null); setStatus((st) => (st === 'unlocked' ? 'locked' : st)); }
      if (s === 'active') away.current = null;
    });
    return () => sub.remove();
  }, []);

  const setPending = useCallback((phrase: string, mode: 'create' | 'import') => setPendingState({ phrase, mode }), []);

  const finish = useCallback(async (pin: string, bio: boolean) => {
    const phrase = pending.phrase;
    if (!phrase) throw new Error('Nothing to save. Start again.');
    await tick();
    const w = openWallet(phrase);
    await saveWallet(phrase, pin, bio);
    setBio(bio);
    setPendingState({ phrase: null, mode: null });
    setWallet(w);
    setStatus('unlocked');
  }, [pending.phrase]);

  const open = useCallback(async () => {
    const phrase = await loadPhrase();
    if (!phrase) { setStatus('none'); return; }
    await tick();
    setWallet(openWallet(phrase));
    setStatus('unlocked');
  }, []);

  const lock = useCallback(() => { setWallet(null); setStatus('locked'); }, []);
  const reset = useCallback(async () => { await removeWallet(); setWallet(null); setRecent([]); setStatus('none'); }, []);
  const addSent = useCallback((s: Sent) => setRecent((r) => [s, ...r].slice(0, 50)), []);

  return <Ctx.Provider value={{ status, wallet, name, biometrics, pending, setPending, finish, open, lock, reset, recent, addSent }}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession outside SessionProvider');
  return s;
}
