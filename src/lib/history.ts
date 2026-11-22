import { INDEXER } from './wallet/core';

export type Activity = {
  height: number; index: number; kind: 'transfer' | 'deposit' | 'withdraw' | 'bridge_out' | 'redeem' | 'mint';
  direction: 'in' | 'out'; counterparty: string | null; amount: string; fee: string | null; memo: string | null; reference: string | null; timestamp: number;
};

/** A wallet's on-chain history from the Intertrain indexer, newest first. `before` pages back by block height. */
export async function fetchActivity(address: string, before?: number): Promise<{ items: Activity[]; complete: boolean }> {
  const url = `${INDEXER}/accounts/${address}/activity?limit=40${before ? `&before=${before}` : ''}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error('Could not load history');
  const body = (await res.json()) as { activity?: Activity[]; backfill?: { complete?: boolean } };
  return { items: body.activity ?? [], complete: !!body.backfill?.complete };
}

export function label(a: Activity) {
  if (a.kind === 'transfer') return a.direction === 'in' ? 'Received' : 'Sent';
  if (a.kind === 'deposit') return 'Bought';
  if (a.kind === 'withdraw') return 'Sold';
  return a.direction === 'in' ? 'Received' : 'Sent';
}

export function when(ts: number) {
  const ms = ts > 1e12 ? ts : ts * 1000;
  const d = new Date(ms);
  const diff = Date.now() - ms;
  if (diff < 60_000) return 'Just now';
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() === new Date().getFullYear() ? undefined : 'numeric' });
}
