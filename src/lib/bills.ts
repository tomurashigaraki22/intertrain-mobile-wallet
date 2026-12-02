/* Paying bills (airtime, data, electricity, cable TV) with K-ESP. The backend locks a naira rate and names the exact
   K-ESP to send to its bills treasury, with a memo that ties the transfer to the order; it then pays the biller in
   naira. No sign-in: the order id is the receipt and the transfer proves who paid. Same API as the web wallet. */
import AsyncStorage from '@react-native-async-storage/async-storage';

const API = 'https://crypto-backend.worldstreetgold.com/v1';

export type BillCategory = 'airtime' | 'data' | 'electricity' | 'cable';
export type BillItem = { code: string; billerCode?: string; name: string; amountNgn?: string; feeNgn: string; validity?: string };
export type Biller = { code: string; name: string; short: string; items: BillItem[]; provider?: string };
export type Catalog = Record<BillCategory, Biller[]>;
export type BillsConfig = { enabled: false } | { enabled: true; rateNgnPerKesp: string; minNgn: number; maxNgn: Record<BillCategory, number>; dailyCapNgn: number; ttlMinutes: number };
export type BillOrder = {
  orderId: string; state: string; category: BillCategory; billerCode: string; billerName: string; itemCode: string; itemName: string;
  customer: string; customerName?: string; customerAddress?: string; amountNgn: string; feeNgn: string; rateNgnPerKesp: string;
  amountMicro: string; amountKesp: string; payTo: string; memo: string; expiresAt: string; txHash?: string; token?: string; units?: string;
};

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try { res = await fetch(`${API}${path}`, { ...init, headers: { 'content-type': 'application/json' } }); }
  catch { throw new Error("Couldn't reach the bills service. Check your connection."); }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) throw new Error(body?.error?.message || 'Bill payments are not available right now. Try again shortly.');
  return body.data as T;
}

export const getBillsConfig = () => call<BillsConfig>('/bills/config').catch((): BillsConfig => ({ enabled: false }));
let catalogCache: { at: number; value: Catalog } | null = null;
export async function getCatalog(): Promise<Catalog> {
  if (catalogCache && Date.now() - catalogCache.at < 10 * 60_000) return catalogCache.value;
  const { catalog } = await call<{ catalog: Catalog }>('/bills/catalog');
  catalogCache = { at: Date.now(), value: catalog };
  return catalog;
}
export const validateCustomer = (body: { category: BillCategory; billerCode: string; itemCode: string; customer: string }) =>
  call<{ customer: string; name?: string; address?: string; minimum?: number; maximum?: number }>('/bills/validate', { method: 'POST', body: JSON.stringify(body) });
export const createBill = (body: { category: BillCategory; billerCode: string; itemCode: string; customer: string; amountNgn?: string; wskAddress: string }) =>
  call<BillOrder>('/bills/orders', { method: 'POST', body: JSON.stringify(body) });
export const markPaid = (orderId: string, txHash: string) => call<BillOrder>(`/bills/orders/${orderId}/paid`, { method: 'POST', body: JSON.stringify({ txHash }) });
export const getBill = (orderId: string) => call<BillOrder>(`/bills/orders/${orderId}`);

export const CATEGORIES: { id: BillCategory; label: string; hint: string; customer: string }[] = [
  { id: 'airtime', label: 'Airtime', hint: 'Top up any line', customer: 'Phone number' },
  { id: 'data', label: 'Data', hint: 'Bundles for every network', customer: 'Phone number' },
  { id: 'electricity', label: 'Electricity', hint: 'Prepaid tokens and postpaid', customer: 'Meter number' },
  { id: 'cable', label: 'Cable TV', hint: 'DStv, GOtv, StarTimes', customer: 'Smartcard / IUC number' },
];
export const categoryOf = (id: string) => CATEGORIES.find((c) => c.id === id);
export const FINAL = ['delivered', 'refunded', 'expired', 'review'];

/* ---------- money ---------- */
export const ngn = (v: number | string, dp = 0) => `₦${Number(v || 0).toLocaleString('en-NG', { minimumFractionDigits: dp, maximumFractionDigits: 2 })}`;
export function toMicro(t: string | number): bigint | null {
  const s = String(t ?? '').trim();
  if (!/^\d+(\.\d{0,6})?$/.test(s)) return null;
  const [w, f = ''] = s.split('.');
  return BigInt(w) * 1_000_000n + BigInt((f + '000000').slice(0, 6));
}
export const fromMicro = (m: bigint) => { const f = (m % 1_000_000n).toString().padStart(6, '0').replace(/0+$/, ''); return (m / 1_000_000n).toString() + (f ? '.' + f : ''); };

/** The order must ask for exactly what it says, to a wsk1 address, with its own memo, at a rate that matches the naira. */
export function orderLooksRight(o: BillOrder | null): boolean {
  if (!o || !/^wsk1[02-9ac-hj-np-z]{20,}$/.test(o.payTo || '')) return false;
  if (o.memo !== `bill:${o.orderId}`) return false;
  const micro = toMicro(o.amountKesp);
  if (micro === null || micro <= 0n || micro.toString() !== String(o.amountMicro)) return false;
  const naira = Number(o.amountNgn) + Number(o.feeNgn || 0);
  const priced = (Number(micro) / 1e6) * Number(o.rateNgnPerKesp);
  return priced >= naira - 0.01 && priced <= naira + (Number(o.rateNgnPerKesp) / 1e6) * 2 + 0.01;
}

/* ---------- customers ---------- */
const PREFIXES: Record<string, string[]> = {
  MTN: ['0803', '0806', '0703', '0706', '0810', '0813', '0814', '0816', '0903', '0906', '0913', '0916', '0704', '07025', '07026'],
  Airtel: ['0802', '0808', '0708', '0812', '0701', '0902', '0901', '0904', '0907', '0912', '0911'],
  Glo: ['0805', '0807', '0705', '0815', '0811', '0905', '0915'],
  '9mobile': ['0809', '0818', '0817', '0909', '0908'],
};
/** A suggestion only: numbers move between networks, so the person always confirms the network. */
export function guessNetwork(phone: string): string | null {
  const p = String(phone || '').replace(/\D/g, '').replace(/^234/, '0');
  if (p.length < 4) return null;
  let best: { net: string; len: number } | null = null;
  for (const [net, list] of Object.entries(PREFIXES)) for (const pre of list) if (p.startsWith(pre) && (!best || pre.length > best.len)) best = { net, len: pre.length };
  return best?.net ?? null;
}
export const cleanPhone = (v: string) => String(v || '').replace(/[^\d+]/g, '').replace(/^\+?234/, '0').slice(0, 11);
export const maskCustomer = (c: string) => (c && c.length > 7 ? `${c.slice(0, 4)}•••${c.slice(-4)}` : c || '');
export function customerOk(category: BillCategory, c: string) {
  if (category === 'airtime' || category === 'data') return /^0[789][01]\d{8}$/.test(c);
  if (category === 'electricity') return /^\d{6,13}$/.test(c);
  return /^\d{8,12}$/.test(c);
}

/* ---------- on this device: saved recipients, payments in flight, and bills for Activity ---------- */
export type Saved = { id: string; category: BillCategory; billerShort: string; itemCode?: string; customer: string; customerName?: string; at: number };
export type Pending = { orderId: string; txHash: string; category: BillCategory; label: string; amountNgn: string; customer: string; at: number };
export type PaidBill = { orderId: string; category: BillCategory; label: string; amountNgn: string; customer: string; status: 'pending' | 'paid' | 'returned' | 'checking' | 'not_paid'; at: number; token?: string };

const SAVED = 'bills.saved.v1';
const PENDING = 'bills.pending.v1';
const PAID = 'bills.history.v1';
const read = async <T,>(k: string): Promise<T[]> => { try { return JSON.parse((await AsyncStorage.getItem(k)) || '[]') as T[]; } catch { return []; } };
const write = (k: string, v: unknown) => AsyncStorage.setItem(k, JSON.stringify(v)).catch(() => undefined);

export const getSaved = () => read<Saved>(SAVED);
export async function saveRecipient(r: Omit<Saved, 'id' | 'at'>) {
  const id = `${r.category}:${r.billerShort}:${r.customer}`;
  const list = [{ ...r, id, at: Date.now() }, ...(await getSaved()).filter((x) => x.id !== id)].slice(0, 30);
  await write(SAVED, list); return list;
}
export async function forgetRecipient(id: string) { const list = (await getSaved()).filter((x) => x.id !== id); await write(SAVED, list); return list; }

export const getPending = () => read<Pending>(PENDING);
export async function setPending(p: Pending) { await write(PENDING, [p, ...(await getPending()).filter((x) => x.orderId !== p.orderId)].slice(0, 10)); }
export async function clearPending(orderId: string) { await write(PENDING, (await getPending()).filter((x) => x.orderId !== orderId)); }

export const getPaidBills = () => read<PaidBill>(PAID);
export async function recordBill(b: PaidBill) { await write(PAID, [b, ...(await getPaidBills()).filter((x) => x.orderId !== b.orderId)].slice(0, 100)); }
export async function updateBill(orderId: string, patch: Partial<PaidBill>) { await write(PAID, (await getPaidBills()).map((x) => (x.orderId === orderId ? { ...x, ...patch } : x))); }
