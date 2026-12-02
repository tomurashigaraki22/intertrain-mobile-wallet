import { useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Clock01Icon, Copy01Icon, Tick02Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { Ticket } from '@/components/Ticket';
import { FlapNumber, RailSpinner } from '@/components/motion';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/Header';
import { Button } from '@/components/Button';
import { Kesp } from '@/components/Kesp';
import { colors, font, radius, type } from '@/theme';
import { success, tap } from '@/lib/haptics';
import { copy } from '@/lib/clipboard';
import { KESP_API } from '@/lib/wallet/core';
import { useSession } from '@/lib/wallet/session';

type Quote = { amountNgn: string; amountKesp: string; sellRateNgnPerKesp: string };
type Order = { orderId: string; quote: Quote; paymentInstructions: Record<string, unknown>; expiresAt: string };
const MIN = 1500;
const PRESETS = [5000, 10000, 20000, 50000];
const ngn = (v: number | string) => Number(v).toLocaleString('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 });

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try { res = await fetch(`${KESP_API}${path}`, { ...init, headers: { 'content-type': 'application/json' } }); }
  catch { throw new Error("Couldn't reach the server. Check your connection and try again."); }
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.success) throw new Error(body?.error?.message || 'Buying is not available right now. Try again shortly.');
  return body.data as T;
}

/* The bank details the provider returns, pulled into labelled rows (account number first, it's what people copy). */
function bankRows(p: Record<string, unknown>): Array<[string, string, boolean]> {
  const src = ((p.deposit as Record<string, unknown>) ?? p) as Record<string, unknown>;
  const pick = (...k: string[]) => k.map((x) => src[x] ?? p[x]).find((v) => typeof v === 'string' || typeof v === 'number');
  const rows: Array<[string, string, boolean]> = [];
  const acct = pick('account_number', 'accountNumber'); if (acct) rows.push(['Account number', String(acct), true]);
  const bank = pick('bank_name', 'bankName'); if (bank) rows.push(['Bank', String(bank), false]);
  const name = pick('account_name', 'accountName'); if (name) rows.push(['Account name', String(name), false]);
  return rows;
}

/* Buy K-ESP with naira: pick an amount, pay by bank transfer, and the K-ESP lands in this wallet on its own. */
export default function Buy() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { wallet } = useSession();
  // opened from a bill that is short: start at what is missing (never under the minimum)
  const { amount: wanted } = useLocalSearchParams<{ amount?: string }>();
  const [amt, setAmt] = useState(wanted && Number(wanted) > 0 ? String(Math.max(MIN, Math.ceil(Number(wanted)))) : '');
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoting, setQuoting] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [state, setState] = useState<string>('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const seq = useRef(0);
  const valid = /^\d+(\.\d{1,2})?$/.test(amt) && Number(amt) >= MIN;

  useEffect(() => {
    setQuote(null);
    if (!valid) return;
    const mine = ++seq.current; setQuoting(true);
    const t = setTimeout(() => api<{ quote: Quote }>(`/quote?amountNgn=${amt}`).then((d) => mine === seq.current && (setQuote(d.quote), setErr(''))).catch((e) => mine === seq.current && setErr(e.message)).finally(() => mine === seq.current && setQuoting(false)), 450);
    return () => clearTimeout(t);
  }, [amt, valid]);

  // follow the order until the K-ESP arrives
  useEffect(() => {
    if (!order) return;
    let stop = false;
    const tick = async () => {
      const o = await api<{ state: string }>(`/orders/${order.orderId}`).catch(() => null);
      if (stop || !o) return;
      setState(o.state);
      if (o.state === 'delivered') success();
    };
    tick();
    const iv = setInterval(tick, 5000);
    const clock = setInterval(() => setNow(Date.now()), 1000);
    return () => { stop = true; clearInterval(iv); clearInterval(clock); };
  }, [order]);

  const rows = useMemo(() => (order ? bankRows(order.paymentInstructions) : []), [order]);
  if (!wallet) return <View style={styles.screen} />;

  const start = async () => {
    setBusy(true); setErr('');
    try { setOrder(await api<Order>('/orders', { method: 'POST', body: JSON.stringify({ amountNgn: amt, address: wallet.address }) })); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Something went wrong.'); }
    setBusy(false);
  };
  const doCopy = async (label: string, v: string) => { tap(); const r = await copy(v); if (r === 'copied') { setCopied(label); setTimeout(() => setCopied(null), 1400); } };

  if (order) {
    const left = Math.max(0, Math.floor((new Date(order.expiresAt).getTime() - now) / 1000));
    const delivered = state === 'delivered';
    const paid = state === 'paid' || state === 'delivering';
    const ended = state === 'expired' || state === 'needs_review' || state === 'underpaid';
    return (
      <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Header title={delivered ? 'Done' : 'Pay by bank transfer'} onBack={() => router.back()} icon="close" inset={false} />
        <ScrollView contentContainerStyle={styles.body}>
          {delivered ? (
            <View style={{ paddingTop: 20 }}>
              <Ticket eyebrow="Delivered" title={<View style={{ flexDirection: 'row', alignItems: 'flex-start' }}><Text style={styles.dueAmt}>{Number(order.quote.amountKesp).toLocaleString(undefined, { maximumFractionDigits: 6 })} </Text><Kesp size={22} /></View>}
                stub={[['Paid', ngn(order.quote.amountNgn)], ['Order', order.orderId.slice(0, 8)], ['Method', 'Bank transfer']]}>
                <Text style={[type.sub, { marginTop: 6 }]}>is now in your wallet</Text>
              </Ticket>
            </View>
          ) : (
            <>
              <View style={styles.due}>
                <Text style={type.eyebrow}>Transfer exactly</Text>
                <FlapNumber value={ngn(order.quote.amountNgn)} height={48} style={styles.dueAmt} />
                <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}><Text style={type.sub}>You get {Number(order.quote.amountKesp).toLocaleString(undefined, { maximumFractionDigits: 6 })} </Text><Kesp size={14} color={colors.mute} weight="600" /></View>
              </View>
              <View style={styles.card}>
                {rows.map(([k, v, big], i) => (
                  <Pressable key={k} onPress={() => doCopy(k, v)} style={[styles.row, i < rows.length - 1 && styles.divider]} accessibilityRole="button" accessibilityLabel={`Copy ${k}`}>
                    <View style={{ flex: 1 }}><Text style={type.eyebrow}>{k}</Text><Text style={[styles.val, big && { fontSize: 22, letterSpacing: 1.5, fontFamily: font.monoBold, fontVariant: ['tabular-nums'] }]}>{v}</Text></View>
                    <View style={styles.copyBtn}><Icon icon={copied === k ? Tick02Icon : Copy01Icon} size={18} color={copied === k ? colors.up : colors.gold} /></View>
                  </Pressable>
                ))}
                {rows.length === 0 && <Text style={[type.sub, { padding: 16 }]}>Payment details are on their way…</Text>}
              </View>
              <View style={styles.status}>
                {paid || !ended ? <RailSpinner size={22} color={paid ? colors.up : colors.gold} /> : <Icon icon={Clock01Icon} size={20} color={colors.down} />}
                <Text style={[type.footnote, { flex: 1, color: ended ? colors.down : colors.mute }]}>
                  {state === 'expired' ? 'This order expired before a payment arrived. If you already paid, contact support with your order number.'
                    : ended ? `We need to check this order by hand. Nothing is lost. Order ${order.orderId.slice(0, 8)}.`
                    : paid ? 'Payment received. Sending your K-ESP…'
                    : `Waiting for your transfer · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left. Pay from your own bank app; your K-ESP arrives on its own.`}
                </Text>
              </View>
            </>
          )}
        </ScrollView>
        <View style={{ paddingHorizontal: 22 }}><Button label={delivered ? 'Done' : 'Close, it will still arrive'} variant={delivered ? 'primary' : 'secondary'} onPress={() => router.back()} /></View>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title="Buy" onBack={() => router.back()} icon="close" inset={false} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.amountBox}>
          <Text style={styles.naira}>₦</Text>
          <TextInput value={amt} onChangeText={(v) => setAmt(v.replace(/[^0-9.]/g, ''))} placeholder="0" placeholderTextColor={colors.faint} keyboardType="decimal-pad" style={styles.amountInput} autoFocus accessibilityLabel="Amount in naira" />
        </View>
        <View style={styles.presets}>{PRESETS.map((p) => <Pressable key={p} onPress={() => { tap(); setAmt(String(p)); }} style={styles.preset}><Text style={styles.presetText}>₦{p.toLocaleString()}</Text></Pressable>)}</View>
        <View style={styles.card}>
          <View style={[styles.row, styles.divider]}><Text style={type.eyebrow}>You receive</Text>
            {quoting ? <RailSpinner size={20} /> : <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}><Text style={styles.val}>{quote ? Number(quote.amountKesp).toLocaleString(undefined, { maximumFractionDigits: 6 }) : '—'} </Text><Kesp size={15} weight="600" /></View>}
          </View>
          <View style={[styles.row, styles.divider]}><Text style={type.eyebrow}>Rate</Text><Text style={styles.valSm}>{quote ? `${ngn(quote.sellRateNgnPerKesp)} per K-ESP` : '—'}</Text></View>
          <View style={styles.row}><Text style={type.eyebrow}>Pay with</Text><Text style={styles.valSm}>Bank transfer</Text></View>
        </View>
        {amt !== '' && !valid && <Text style={styles.err}>The minimum is {ngn(MIN)}.</Text>}
        {!!err && <Text style={styles.err}>{err}</Text>}
        <Text style={[type.footnote, { paddingHorizontal: 4 }]}>No account needed. Your K-ESP is sent to this wallet automatically once your transfer arrives, usually within a few minutes.</Text>
      </ScrollView>
      <View style={{ paddingHorizontal: 22, paddingBottom: Math.max(insets.bottom, 16) }}><Button label="Continue" disabled={!valid || !quote} loading={busy} onPress={start} /></View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 20, paddingTop: 8, gap: 14, flexGrow: 1 },
  center: { alignItems: 'center', paddingTop: 50 },
  amountBox: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 18 },
  naira: { color: colors.gold, fontSize: 40, fontFamily: font.semibold, marginRight: 6 },
  amountInput: { color: colors.ink, fontSize: 54, fontFamily: font.monoBold, fontVariant: ['tabular-nums'], letterSpacing: -2, minWidth: 60, textAlign: 'center' },
  presets: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  preset: { flex: 1, paddingVertical: 11, borderRadius: radius.pill, backgroundColor: colors.surface, alignItems: 'center', borderWidth: 1, borderColor: colors.line },
  presetText: { color: colors.ink, fontSize: 13, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: 16, borderWidth: 1, borderColor: colors.lineSoft },
  copyBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 15, gap: 12 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  val: { color: colors.ink, fontSize: 17, fontFamily: font.mono, fontVariant: ['tabular-nums'], marginTop: 4 },
  valSm: { color: colors.ink, fontSize: 14, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
  err: { ...type.footnote, color: colors.down, paddingHorizontal: 4 },
  due: { alignItems: 'center', paddingVertical: 16, gap: 4 },
  dueAmt: { color: colors.gold, fontSize: 36, lineHeight: 48, fontFamily: font.monoBold, fontVariant: ['tabular-nums'], letterSpacing: -1.5 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft },
});
