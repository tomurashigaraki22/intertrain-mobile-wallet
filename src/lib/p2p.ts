/**
 * P2P market client: Espees (ESP) for naira. Same backend and rules as the web wallet:
 *  - sign-in is a signature from this wallet's key (free, no password); the session is kept for a week
 *  - a seller locks Espees in escrow by paying an Espees payment link; the market sends them to the buyer's Espees
 *    wallet only when the seller confirms the naira arrived (or support settles a dispute)
 *  - the market picks payments up by itself, so closing the app mid-way never loses one
 */
import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import type { Wallet } from '@/lib/wallet/core';

export const P2P_API = 'https://crypto-backend.worldstreetgold.com/v1';
const web = Platform.OS === 'web';
const store = {
  async get(k: string) { return web ? globalThis.localStorage?.getItem(k) ?? null : SecureStore.getItemAsync(k); },
  async set(k: string, v: string) { if (web) globalThis.localStorage?.setItem(k, v); else await SecureStore.setItemAsync(k, v); },
};
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
const sessionKey = (a: string) => `intertrain.p2p.session.${a.slice(-16)}`;

export type Bank = { bankCode?: string; bankName: string; accountNumber: string; accountName: string; verified?: boolean };
export type Stats = { completed: number; completionRate: number | null };
export type Ad = {
  adId: string; side: 'sell' | 'buy'; status: 'funding' | 'active' | 'paused' | 'closed'; owner: string; mine?: boolean;
  price: string; minNgn: string; maxNgn: string; available?: string; total?: string; payUrl?: string; payWindowMinutes: number; terms?: string; ownerStats?: Stats;
};
export type TradeStatus = 'awaiting_escrow' | 'awaiting_payment' | 'paid' | 'disputed' | 'released' | 'cancelled' | 'refunded';
export type Trade = {
  tradeId: string; adId: string; role: 'buyer' | 'seller'; status: TradeStatus; seller: string; buyer: string;
  amount: string; price: string; ngn: string; bank?: Bank; receiveWallet?: string; escrowDeadline?: string; payDeadline?: string;
  deposit?: { payUrl?: string; amount: string }; messages: { mine: boolean; text: string; at: string }[]; createdAt?: string;
};
export type Config = { enabled: boolean; asset?: 'ESP'; minNgn?: number; maxNgn?: number; maxAdEsp?: number; payWindows?: number[]; bankLookup?: boolean };
export type Profile = { bank?: Bank; espeesWallet?: string; completed: number; cancelled: number };
export type Me = { address: string; profile: Profile; ads: Ad[]; trades: Trade[] };
export type PayLink = { payUrl: string; amount: string };
export type Kind = 'ad' | 'trade';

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
export const saveEspeesWallet = (w: Wallet, address: string) => authed<{ espeesWallet: string }>(w, '/p2p/me/espees', { method: 'PUT', body: JSON.stringify({ wallet: address }) });
export const createAd = (w: Wallet, ad: Record<string, unknown>) => post<{ adId: string; status: string; deposit?: PayLink }>(w, '/p2p/ads', ad);
export const adAction = (w: Wallet, adId: string, action: 'pause' | 'resume' | 'close') => post<unknown>(w, `/p2p/ads/${adId}/${action}`);
export const openTrade = (w: Wallet, adId: string, amountEsp: string) => post<{ tradeId: string; status: TradeStatus; deposit?: PayLink }>(w, '/p2p/trades', { adId, amountEsp });
export const getTrade = (w: Wallet, id: string) => authed<Trade>(w, `/p2p/trades/${id}`);
export const tradeAction = (w: Wallet, id: string, action: 'paid' | 'release' | 'cancel' | 'dispute' | 'message', text?: string) => post<Trade>(w, `/p2p/trades/${id}/${action}`, text ? { text } : {});
/** Has the Espees payment for an ad or trade landed? { status: 'pending', payUrl } until it has. */
export const checkDeposit = (w: Wallet, kind: Kind, id: string) => post<{ status: string; payUrl?: string }>(w, kind === 'ad' ? `/p2p/ads/${id}/deposit` : `/p2p/trades/${id}/deposit`);
/** A fresh Espees payment link if the last one expired or was declined. */
export const newPayLink = (w: Wallet, kind: Kind, id: string) => post<PayLink>(w, kind === 'ad' ? `/p2p/ads/${id}/pay-link` : `/p2p/trades/${id}/pay-link`);

/* ---------- formatting ---------- */
export const naira = (v: string | number) => `₦${Number(v || 0).toLocaleString('en-NG', { maximumFractionDigits: 2 })}`;
export const esp = (v: string | number | undefined) => Number(v || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
/** "12.5" -> 1250 hundredths, or null if it isn't an amount with at most 2 decimals. */
export const toCents = (t: string) => { const s = t.trim(); if (!/^\d+(\.\d{0,2})?$/.test(s)) return null; const [a, b = ''] = s.split('.'); return Number(a) * 100 + Number((b + '00').slice(0, 2)); };
export const centsText = (c: number) => (c / 100).toFixed(2).replace(/\.00$/, '');
export const isEspeesWallet = (s: string) => /^[A-Za-z0-9._@:-]{3,120}$/.test(s.trim());
export const OPEN: TradeStatus[] = ['awaiting_escrow', 'awaiting_payment', 'paid', 'disputed'];
export const STATUS: Record<TradeStatus, string> = {
  awaiting_escrow: 'Waiting for Espees in escrow', awaiting_payment: 'Waiting for payment', paid: 'Paid · awaiting release',
  disputed: 'In dispute', released: 'Completed', cancelled: 'Cancelled', refunded: 'Refunded to seller',
};
