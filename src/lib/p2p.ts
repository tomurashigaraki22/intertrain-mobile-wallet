/**
 * P2P market client. Same backend and rules as the web wallet:
 *  - sign-in is a signature from this wallet's key (free, no password); the session is kept for a week
 *  - K-ESP for a sale goes into the market's escrow with a memo naming the ad or trade, and is released to the buyer
 *    only when the seller confirms the naira arrived (or support settles a dispute)
 *  - a deposit is remembered until the market credits it, so closing the app mid-way never loses one
 */
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { fromBase, type Wallet } from '@/lib/wallet/core';

export const P2P_API = 'https://crypto-backend.worldstreetgold.com/v1';
const web = Platform.OS === 'web';
const store = {
  async get(k: string) { return web ? globalThis.localStorage?.getItem(k) ?? null : SecureStore.getItemAsync(k); },
  async set(k: string, v: string) { if (web) globalThis.localStorage?.setItem(k, v); else await SecureStore.setItemAsync(k, v); },
};
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const sessionKey = (a: string) => `intertrain.p2p.session.${a.slice(-16)}`;
const PENDING = 'intertrain.p2p.deposits';

export type Bank = { bankCode?: string; bankName: string; accountNumber: string; accountName: string; verified?: boolean };
export type Stats = { completed: number; completionRate: number | null };
export type Ad = {
  adId: string; side: 'sell' | 'buy'; status: 'funding' | 'active' | 'paused' | 'closed'; owner: string; mine?: boolean;
  price: string; minNgn: string; maxNgn: string; availableMicro?: string; totalMicro?: string; payWindowMinutes: number; terms?: string; ownerStats?: Stats;
};
export type TradeStatus = 'awaiting_escrow' | 'awaiting_payment' | 'paid' | 'disputed' | 'released' | 'cancelled' | 'refunded';
export type Trade = {
  tradeId: string; adId: string; role: 'buyer' | 'seller'; status: TradeStatus; seller: string; buyer: string;
  amountMicro: string; price: string; ngn: string; bank?: Bank; escrowDeadline?: string; payDeadline?: string;
  deposit?: { memo: string; micro: string }; messages: { mine: boolean; text: string; at: string }[]; createdAt?: string;
};
export type Config = { enabled: boolean; escrowAddress?: string; minNgn?: number; maxNgn?: number; payWindows?: number[]; bankLookup?: boolean };
export type Me = { address: string; profile: { bank?: Bank; completed: number; cancelled: number }; ads: Ad[]; trades: Trade[] };
type Deposit = { to: string; micro: string; memo: string };

class ApiError extends Error { constructor(msg: string, public status?: number, public code?: string) { super(msg); } }
let session: { address: string; token: string; expiresAt: string } | null = null;

async function call<T>(path: string, init: RequestInit = {}, auth = true): Promise<T> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (auth && session) headers.authorization = `Bearer ${session.token}`;
  let res: Response;
  try { res = await fetch(`${P2P_API}${path}`, { ...init, headers }); } catch { throw new ApiError("Couldn't reach the P2P market. Check your connection."); }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) throw new ApiError(body?.error?.message || body?.message || 'The P2P market is not available right now.', res.status, body?.error?.code);
  return body.data as T;
}

export async function signIn(wallet: Wallet, force = false) {
  if (!force) {
    if (session?.address === wallet.address && new Date(session.expiresAt).getTime() > Date.now() + 60_000) return session;
    try {
      const s = JSON.parse((await store.get(sessionKey(wallet.address))) || 'null');
      if (s && new Date(s.expiresAt).getTime() > Date.now() + 60_000) return (session = s);
    } catch { /* sign in again */ }
  }
  const { message } = await call<{ message: string }>('/p2p/auth/challenge', { method: 'POST', body: JSON.stringify({ address: wallet.address }) }, false);
  const signature = hex(wallet.keypair.sign(new TextEncoder().encode(message)));
  const r = await call<{ token: string; address: string; expiresAt: string }>('/p2p/auth/verify', { method: 'POST', body: JSON.stringify({ address: wallet.address, publicKey: hex(wallet.publicKey), signature, message }) }, false);
  session = { address: r.address, token: r.token, expiresAt: r.expiresAt };
  await store.set(sessionKey(wallet.address), JSON.stringify(session)).catch(() => {});
  return session;
}

async function authed<T>(wallet: Wallet, path: string, init?: RequestInit): Promise<T> {
  await signIn(wallet);
  try { return await call<T>(path, init); } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401) throw e;
    await signIn(wallet, true);
    return call<T>(path, init);
  }
}
const post = <T>(wallet: Wallet, path: string, body?: unknown) => authed<T>(wallet, path, { method: 'POST', body: JSON.stringify(body ?? {}) });

/** Offers the last market load returned, so a screen opened from the list has the ad at once. */
export const adCache = new Map<string, Ad>();

export const getConfig = () => call<Config>('/p2p/config', {}, false).catch((): Config => ({ enabled: false }));
export const getAds = async (side: 'sell' | 'buy') => {
  const { ads } = await call<{ ads: Ad[] }>(`/p2p/ads?side=${side}`, {}, Boolean(session));
  ads.forEach((a) => adCache.set(a.adId, a));
  return ads;
};
export const getMe = (w: Wallet) => authed<Me>(w, '/p2p/me');
export const getBanks = () => call<{ banks: { code: string; name: string }[] }>('/p2p/banks', {}, false).then((d) => d.banks).catch(() => []);
export const saveBank = (w: Wallet, b: Partial<Bank>) => authed<{ bank: Bank }>(w, '/p2p/me/bank', { method: 'PUT', body: JSON.stringify(b) });
export const createAd = (w: Wallet, ad: Record<string, unknown>) => post<{ adId: string; status: string; deposit?: Deposit }>(w, '/p2p/ads', ad);
export const adAction = (w: Wallet, adId: string, action: 'pause' | 'resume' | 'close') => post<unknown>(w, `/p2p/ads/${adId}/${action}`);
export const openTrade = (w: Wallet, adId: string, amountKesp: string) => post<{ tradeId: string; status: TradeStatus; deposit?: Deposit }>(w, '/p2p/trades', { adId, amountKesp });
export const getTrade = (w: Wallet, id: string) => authed<Trade>(w, `/p2p/trades/${id}`);
export const tradeAction = (w: Wallet, id: string, action: 'paid' | 'release' | 'cancel' | 'dispute' | 'message', text?: string) => post<Trade>(w, `/p2p/trades/${id}/${action}`, text ? { text } : {});

/* ---------- escrow deposits ---------- */
type Pending = { kind: 'ad' | 'trade'; id: string; hash: string; at: number };
const readPending = async (): Promise<Pending[]> => { try { return JSON.parse((await store.get(PENDING)) || '[]'); } catch { return []; } };
const writePending = (l: Pending[]) => store.set(PENDING, JSON.stringify(l)).catch(() => {});
const drop = async (hash: string) => writePending((await readPending()).filter((x) => x.hash !== hash));

async function report(w: Wallet, p: Pending) {
  const path = p.kind === 'ad' ? `/p2p/ads/${p.id}/deposit` : `/p2p/trades/${p.id}/deposit`;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await post<{ status: string }>(w, path, { txHash: p.hash });
      if (r.status !== 'pending') { await drop(p.hash); return r; }
    } catch (e) {
      const err = e as ApiError;
      if (!(err.status === 400 && /not found/i.test(err.message))) { if (err.status && err.status < 500) await drop(p.hash); throw e; }
    }
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new Error('Your deposit is taking a while to confirm. It is saved and will be credited when you come back.');
}

/** Sends exactly what the market asked for into escrow, then waits for it to be credited. */
export async function depositToEscrow(w: Wallet, kind: 'ad' | 'trade', id: string, d: Deposit, fee: bigint) {
  const r = await w.transfer(d.to, fromBase(BigInt(d.micro), 6), { memo: d.memo, fee });
  const p = { kind, id, hash: r.hash, at: Date.now() };
  await writePending([...(await readPending()).filter((x) => x.id !== id), p]);
  return report(w, p);
}
export async function resumeDeposits(w: Wallet) {
  for (const p of await readPending()) {
    if (Date.now() - p.at > 24 * 3600_000) { await drop(p.hash); continue; }
    await report(w, p).catch(() => {});
  }
}

/* ---------- formatting ---------- */
export const naira = (v: string | number) => `₦${Number(v || 0).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
export const kesp = (micro: string | bigint | number) => Number(fromBase(BigInt(micro || 0), 6)).toLocaleString(undefined, { maximumFractionDigits: 6 });
export const toMicro = (t: string) => { const s = t.trim(); if (!/^\d+(\.\d{0,6})?$/.test(s)) return null; const [a, b = ''] = s.split('.'); return BigInt(a) * 1_000_000n + BigInt((b + '000000').slice(0, 6)); };
export const OPEN: TradeStatus[] = ['awaiting_escrow', 'awaiting_payment', 'paid', 'disputed'];
export const STATUS: Record<TradeStatus, string> = {
  awaiting_escrow: 'Waiting for escrow', awaiting_payment: 'Waiting for payment', paid: 'Paid · awaiting release',
  disputed: 'In dispute', released: 'Completed', cancelled: 'Cancelled', refunded: 'Refunded to seller',
};
