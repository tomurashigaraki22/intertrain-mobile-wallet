/* What a scanned QR code can mean for a send: an Intertrain address, an EVM-form address, an @username,
   or an `intertrain:<address>?amount=` payment link. Anything else is rejected with a clear message. */
export type ScanResult = { to: string; amount?: string };

export function parseScan(raw: string): ScanResult | null {
  const text = raw.trim();
  let to = text;
  let amount: string | undefined;
  const uri = /^(?:intertrain|wsk):(?:\/\/)?([^?]+)(?:\?(.*))?$/i.exec(text);
  if (uri) {
    to = decodeURIComponent(uri[1]!);
    const q = new URLSearchParams(uri[2] ?? '');
    const a = q.get('amount');
    if (a && /^\d+(\.\d{1,6})?$/.test(a)) amount = a;
  }
  if (/^(wsk1|mna1)[02-9ac-hj-np-z]{20,}$/i.test(to) || /^0x[0-9a-fA-F]{40}$/.test(to) || /^@?[a-z][a-z0-9_]{2,19}$/.test(to)) return { to, amount };
  return null;
}

/* A one-slot handoff from the scanner back to the screen that opened it. */
let pending: ScanResult | null = null;
export const putScan = (r: ScanResult) => { pending = r; };
export const takeScan = () => { const r = pending; pending = null; return r; };
