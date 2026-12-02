import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Copy01Icon, Tick02Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { BILL_ICONS } from '@/components/BillIcons';
import { Header } from '@/components/Header';
import { Button } from '@/components/Button';
import { Kesp } from '@/components/Kesp';
import { RailSpinner } from '@/components/motion';
import { colors, font, radius, type } from '@/theme';
import { success, tap } from '@/lib/haptics';
import { copy } from '@/lib/clipboard';
import { client } from '@/lib/wallet/core';
import { useSession } from '@/lib/wallet/session';
import {
  CATEGORIES, FINAL, categoryOf, cleanPhone, clearPending, createBill, customerOk, fromMicro, getBill, getBillsConfig, getCatalog, getPending,
  getSaved, guessNetwork, markPaid, ngn, orderLooksRight, recordBill, saveRecipient, setPending, toMicro, updateBill, validateCustomer,
  type BillCategory, type BillOrder, type BillsConfig, type Catalog, type PaidBill,
} from '@/lib/bills';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const summary = (o: { category: string; billerName: string }) => `${categoryOf(o.category)?.label ?? 'Bill'} · ${o.billerName}`;
type View_ = 'loading' | 'form' | 'review' | 'progress' | 'done' | 'failed' | 'checking';
type Check = { state: 'idle' | 'checking' | 'ok' | 'bad'; name?: string; address?: string; message?: string; min?: number; max?: number };

/* One bill, from the form to the receipt. Opened with ?category=… (optionally &saved=<id>) or ?orderId=… to reopen. */
export default function Bill() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { wallet } = useSession();
  const params = useLocalSearchParams<{ category?: string; saved?: string; orderId?: string }>();
  const category = (CATEGORIES.some((c) => c.id === params.category) ? params.category : 'airtime') as BillCategory;
  const cat = categoryOf(category)!;
  const phoneish = category === 'airtime' || category === 'data';
  const needsCheck = category === 'electricity' || category === 'cable';

  const [view, setView] = useState<View_>(params.orderId ? 'loading' : 'form');
  const [cfg, setCfg] = useState<BillsConfig | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [loadErr, setLoadErr] = useState('');
  const [billerShort, setBillerShort] = useState('');
  const [picked, setPicked] = useState(false);
  const [itemCode, setItemCode] = useState('');
  const [customer, setCustomer] = useState('');
  const [amount, setAmount] = useState('');
  // the lookup result belongs to one biller + item + number; anything else reads as idle
  const [checked, setChecked] = useState<Check & { key: string }>({ state: 'idle', key: '' });
  const [order, setOrder] = useState<(BillOrder & { billerShort?: string }) | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(0);
  const [balance, setBalance] = useState<string>('0');
  const [fee, setFee] = useState<bigint>(1n);
  const [copied, setCopied] = useState(false);
  const [savedIt, setSavedIt] = useState(false);
  const live = useRef(true);
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);

  useEffect(() => {
    getBillsConfig().then(setCfg);
    if (!params.orderId) getCatalog().then(setCatalog).catch((e) => setLoadErr(e.message));
    if (wallet) wallet.balance().then(setBalance).catch(() => {});
    client.chainInfo().then((c) => { if (c.fee_minimum) setFee(BigInt(c.fee_minimum)); }).catch(() => {});
  }, [wallet, params.orderId]);

  // a saved recipient fills the form in
  useEffect(() => {
    if (!params.saved) return;
    getSaved().then((list) => {
      const s = list.find((x) => x.id === params.saved);
      if (!s) return;
      setBillerShort(s.billerShort); setPicked(true); setCustomer(s.customer); if (s.itemCode) setItemCode(s.itemCode);
    });
  }, [params.saved]);

  /* Defaults are worked out, not stored: the first provider for meters and TV, the network the number suggests until
     the person picks one, and the only (or first) item where there is no plan to choose. */
  const billers = catalog?.[category] ?? [];
  const guessed = phoneish && !picked ? guessNetwork(customer) : null;
  const billerName = guessed && billers.some((b) => b.short === guessed) ? guessed : billerShort || (!phoneish ? billers[0]?.short ?? '' : '');
  const biller = billers.find((b) => b.short === billerName) ?? null;
  const chosenItem = biller?.items.find((i) => i.code === itemCode) ?? null;
  const item = chosenItem ?? (biller && (category === 'airtime' || category === 'electricity') ? biller.items[0] ?? null : null);
  const itemKey = item?.code ?? '';

  const clean = phoneish ? cleanPhone(customer) : customer.replace(/\D/g, '');
  const okCustomer = customerOk(category, clean);

  // meters and smartcards: look the name up as soon as the number is complete
  const checkKey = needsCheck && okCustomer && biller && itemKey ? `${biller.code}/${itemKey}/${clean}` : '';
  const check: Check = checked.key === checkKey && checkKey ? checked : { state: 'idle' };
  useEffect(() => {
    if (!checkKey || !biller) return;
    let on = true;
    const t = setTimeout(() => {
      setChecked({ state: 'checking', key: checkKey });
      validateCustomer({ category, billerCode: biller.code, itemCode: itemKey, customer: clean })
        .then((r) => on && setChecked({ state: 'ok', name: r.name, address: r.address, min: r.minimum, max: r.maximum, key: checkKey }))
        .catch((e) => on && setChecked({ state: 'bad', message: e.message, key: checkKey }));
    }, 500);
    return () => { on = false; clearTimeout(t); };
  }, [checkKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const rate = cfg?.enabled ? Number(cfg.rateNgnPerKesp) : 0;
  const fixed = item?.amountNgn ? Number(item.amountNgn) : null;
  const amt = fixed ?? (/^\d+(\.\d{1,2})?$/.test(amount) ? Number(amount) : 0);
  const minNgn = Math.max(cfg?.enabled ? cfg.minNgn : 50, check.min ?? 0);
  const maxNgn = Math.min(cfg?.enabled ? cfg.maxNgn[category] : Infinity, check.max ?? Infinity);
  const amountProblem = !fixed && amount && amt > 0 ? (amt < minNgn ? `The minimum is ${ngn(minNgn)}.` : amt > maxNgn ? `The maximum is ${ngn(maxNgn)}.` : '') : '';
  const feeNgn = Number(item?.feeNgn || 0);
  const ready = !!(cfg?.enabled && biller && item && okCustomer && amt > 0 && !amountProblem && (!needsCheck || check.state === 'ok'));

  const review = async () => {
    if (!wallet || !biller) return;
    setBusy(true); setErr('');
    try {
      const o = await createBill({ category, billerCode: biller.code, itemCode: itemKey, customer: clean, amountNgn: fixed ? undefined : String(amt), wskAddress: wallet.address });
      if (!orderLooksRight(o)) throw new Error("This payment couldn't be set up safely. Nothing was taken. Try again.");
      setOrder({ ...o, billerShort: biller.short }); setNow(Date.now()); setView('review');
    } catch (e) { setErr(e instanceof Error ? e.message : 'Something went wrong.'); }
    setBusy(false);
  };

  useEffect(() => { if (view !== 'review') return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [view]);
  const leftMs = order ? new Date(order.expiresAt).getTime() - now : 0;
  const expired = view === 'review' && leftMs <= 15_000;
  const need = order ? BigInt(order.amountMicro) + fee : 0n;
  const have = toMicro(balance) ?? 0n;
  const short = order && have < need ? need - have : 0n;

  const finish = async (s: BillOrder) => {
    const status: PaidBill['status'] = s.state === 'delivered' ? 'paid' : s.state === 'refunded' ? 'returned' : s.state === 'review' ? 'checking' : s.state === 'expired' ? 'not_paid' : 'pending';
    await updateBill(s.orderId, { status, token: s.token });
    if (FINAL.includes(s.state)) await clearPending(s.orderId);
    setView(s.state === 'delivered' ? 'done' : s.state === 'review' ? 'checking' : s.state === 'awaiting_transfer' || s.state === 'processing' ? 'progress' : 'failed');
    if (s.state === 'delivered') success();
  };
  const follow = async (o: BillOrder) => {
    setOrder((prev) => ({ ...(prev ?? {}), ...o }));
    for (let i = 0; i < 300 && live.current; i++) {
      const s = await getBill(o.orderId).catch(() => null);
      if (s && live.current) {
        setOrder((prev) => ({ ...(prev ?? {}), ...s }));
        if (FINAL.includes(s.state) || s.state === 'refunding') { await finish(s); if (s.state !== 'refunding') return; }
      }
      await wait(i < 15 ? 3000 : 5000);
    }
  };

  const pay = async () => {
    if (!wallet || !order || expired || short > 0n) return;
    setBusy(true); setErr('');
    let hash: string;
    try {
      ({ hash } = await wallet.transfer(order.payTo, order.amountKesp, { memo: order.memo, wait: false }));
    } catch (e) {
      setBusy(false);
      setErr(/insufficient/i.test(e instanceof Error ? e.message : '') ? "You don't have enough to cover this and the network fee." : "The payment wasn't sent. Nothing was taken. Try again.");
      return;
    }
    const label = summary(order);
    await setPending({ orderId: order.orderId, txHash: hash, category, label, amountNgn: order.amountNgn, customer: order.customer, at: Date.now() });
    await recordBill({ orderId: order.orderId, category, label, amountNgn: order.amountNgn, customer: order.customer, status: 'pending', at: Date.now() });
    setBusy(false); setView('progress');
    for (let i = 0; i < 5; i++) { if (await markPaid(order.orderId, hash).then(() => true).catch(() => false)) break; await wait(2000); }
    follow({ ...order, txHash: hash, state: 'awaiting_transfer' });
  };

  // reopening a bill from the Bills tab or a payment that was in flight
  useEffect(() => {
    if (!params.orderId) return;
    (async () => {
      const p = (await getPending()).find((x) => x.orderId === params.orderId);
      if (p?.txHash) await markPaid(params.orderId!, p.txHash).catch(() => null);
      const s = await getBill(params.orderId!).catch(() => null);
      if (!s) { setLoadErr("This bill couldn't be loaded. Check your connection."); setView('failed'); return; }
      setOrder(s);
      if (FINAL.includes(s.state)) await finish(s);
      else { setView('progress'); follow(s); }
    })();
  }, [params.orderId]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => router.back();
  const buyShort = () => router.push({ pathname: '/buy', params: { amount: String(Math.ceil((Number(fromMicro(short)) * Number(order?.rateNgnPerKesp ?? 0) * 1.1) / 100) * 100) } });
  const doSave = async () => {
    if (!order) return;
    await saveRecipient({ category: order.category, billerShort: order.billerShort ?? order.billerName, itemCode: order.category === 'electricity' ? order.itemCode : undefined, customer: order.customer, customerName: order.customerName });
    setSavedIt(true); tap();
  };
  const [isSaved, setIsSaved] = useState(false);
  useEffect(() => { if (order) getSaved().then((l) => setIsSaved(l.some((s) => s.category === order.category && s.customer === order.customer))); }, [order?.orderId]); // eslint-disable-line react-hooks/exhaustive-deps

  const step = !order ? 0 : order.state === 'processing' ? 2 : order.txHash ? 1 : 0;
  const steps = ['Sending your K-ESP', 'Confirming on Intertrain', `Paying ${order?.billerName ?? 'the biller'}`];
  const mm = Math.max(0, Math.floor(leftMs / 60000)), ss = Math.max(0, Math.floor((leftMs % 60000) / 1000));
  const foot = (children: React.ReactNode) => <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, 16) }]}>{children}</View>;

  if (!wallet) return <View style={styles.screen} />;

  if (view === 'loading') return <View style={styles.screen}><Header title="Bill" onBack={close} icon="close" inset={false} /><View style={styles.center}><RailSpinner size={34} /></View></View>;

  if (view === 'review' && order) return (
    <View style={styles.screen}>
      <Header title="Review" onBack={() => setView('form')} inset={false} />
      <ScrollView contentContainerStyle={styles.body}>
        <Sum o={order} />
        <View style={styles.card}>
          <Row k="For" v={`${order.customerName ? `${order.customerName} · ` : ''}${order.customer}`} sub={order.customerAddress} />
          {Number(order.feeNgn) > 0 && <Row k="Service fee" v={ngn(order.feeNgn, 2)} />}
          <Row k="You pay" v={`${order.amountKesp} K-ESP at ${ngn(order.rateNgnPerKesp, 2)} each`} />
          <Row k="Network fee" v={`${fromMicro(fee)} K-ESP`} last />
        </View>
        <Text style={[type.footnote, expired && { color: colors.down }]}>{expired ? 'This price has expired. Get a new one to continue.' : `Price held for ${mm}:${String(ss).padStart(2, '0')}.`}</Text>
        {short > 0n && !expired && (
          <Pressable onPress={buyShort} style={styles.notice} accessibilityRole="button"><Text style={type.footnote}>You need {fromMicro(short)} more K-ESP. <Text style={{ color: colors.gold }}>Buy with naira</Text></Text></Pressable>
        )}
        <Text style={type.footnote}>{phoneish ? "Check the number and network. Airtime and data can't be taken back once sent." : "Check the name. Payments to a meter or smartcard can't be reversed."}</Text>
        {!!err && <Text style={styles.err}>{err}</Text>}
      </ScrollView>
      {foot(expired ? <Button label="Get a new price" loading={busy} onPress={review} /> : <Button label={`Pay ${ngn(Number(order.amountNgn) + Number(order.feeNgn))}`} loading={busy} disabled={short > 0n} onPress={pay} />)}
    </View>
  );

  if (view === 'progress' && order) return (
    <View style={styles.screen}>
      <Header title="Paying" inset={false} />
      <ScrollView contentContainerStyle={styles.body}>
        <Sum o={order} />
        <View style={{ gap: 18, paddingVertical: 8 }}>
          {steps.map((s, i) => (
            <View key={s} style={styles.step}>
              <View style={[styles.dot, i < step && { backgroundColor: colors.upSoft, borderColor: 'transparent' }, i === step && { borderColor: colors.gold }]}>
                {i < step ? <Icon icon={Tick02Icon} size={16} color={colors.up} /> : i === step ? <RailSpinner size={16} /> : null}
              </View>
              <Text style={[type.body, { color: i <= step ? colors.ink : colors.mute }]}>{s}</Text>
            </View>
          ))}
        </View>
        <Text style={type.footnote}>Usually under a minute. You can close this; it keeps going, and the result shows in Bills.</Text>
      </ScrollView>
      {foot(<Button label="Close for now" variant="secondary" onPress={close} />)}
    </View>
  );

  if (view === 'done' && order) return (
    <View style={styles.screen}>
      <Header title="Paid" onBack={close} icon="close" inset={false} />
      <ScrollView contentContainerStyle={[styles.body, { alignItems: 'center' }]}>
        <View style={styles.ok}><Icon icon={Tick02Icon} size={34} color={colors.up} /></View>
        <Text style={styles.sumAmt}>{ngn(order.amountNgn)}</Text>
        <Text style={[type.sub, { textAlign: 'center' }]}>{summary(order)} for {order.customerName || order.customer}</Text>
        {!!order.token && (
          <Pressable onPress={async () => { tap(); if ((await copy(order.token!.replace(/\s/g, ''))) === 'copied') { setCopied(true); setTimeout(() => setCopied(false), 1400); } }} style={styles.token} accessibilityRole="button" accessibilityLabel="Copy token">
            <Text style={type.eyebrow}>Your token</Text>
            <Text style={styles.tokenText} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{order.token}</Text>
            {!!order.units && <Text style={type.footnote}>{order.units}</Text>}
            <View style={styles.copyRow}><Icon icon={copied ? Tick02Icon : Copy01Icon} size={16} color={copied ? colors.up : colors.gold} /><Text style={{ color: colors.gold, fontFamily: font.medium }}>{copied ? 'Copied' : 'Copy token'}</Text></View>
          </Pressable>
        )}
        {order.category === 'electricity' && !order.token && <Text style={[type.footnote, { textAlign: 'center' }]}>Your token is on its way from the DisCo. Open this bill from Bills in a few minutes to see it.</Text>}
        <Text style={[type.footnote, { fontFamily: font.code }]}>Ref {order.orderId.slice(0, 8)}</Text>
      </ScrollView>
      {foot(<View style={{ gap: 10 }}>
        {!isSaved && !savedIt && <Button label={`Save ${order.category === 'electricity' ? 'this meter' : order.category === 'cable' ? 'this smartcard' : 'this number'}`} variant="secondary" onPress={doSave} />}
        <Button label="Done" onPress={close} />
      </View>)}
    </View>
  );

  if (view === 'checking' && order) return (
    <View style={styles.screen}>
      <Header title="Checking" onBack={close} icon="close" inset={false} />
      <ScrollView contentContainerStyle={styles.body}>
        <Sum o={order} />
        <Text style={type.body}>We received your K-ESP and are checking this payment by hand. Nothing is lost: it is either paid or returned to your wallet. Keep this reference if you contact support.</Text>
        <Text style={[type.footnote, { fontFamily: font.code }]}>{order.orderId}</Text>
      </ScrollView>
      {foot(<Button label="Close" onPress={close} />)}
    </View>
  );

  if (view === 'failed') return (
    <View style={styles.screen}>
      <Header title={order?.state === 'refunded' ? 'Returned' : 'Not paid'} onBack={close} icon="close" inset={false} />
      <ScrollView contentContainerStyle={styles.body}>
        {order && <Sum o={order} />}
        <Text style={type.body}>
          {loadErr || (order?.state === 'refunded' ? `This bill couldn't be paid, so your ${order.amountKesp} K-ESP was sent back to your wallet.`
            : order?.state === 'refunding' ? `This bill couldn't be paid. Your ${order.amountKesp} K-ESP is on its way back to your wallet.`
            : `This price expired before your K-ESP arrived. ${order?.txHash ? 'If it left your wallet, it will be sent back.' : 'Nothing was taken.'}`)}
        </Text>
        {order && <Text style={[type.footnote, { fontFamily: font.code }]}>{order.orderId}</Text>}
      </ScrollView>
      {foot(<Button label="Close" onPress={close} />)}
    </View>
  );

  // the form
  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title={cat.label} onBack={close} icon="close" inset={false} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        {cfg && !cfg.enabled && <Text style={styles.err}>Bill payments are not available right now. Try again shortly.</Text>}
        {!!loadErr && !catalog && <Text style={styles.err}>{loadErr}</Text>}
        {!catalog && !loadErr && <View style={styles.center}><RailSpinner size={28} /></View>}

        {catalog && phoneish && (
          <>
            <Field label={cat.customer}>
              <TextInput value={customer} onChangeText={(v) => setCustomer(cleanPhone(v))} placeholder="0803 123 4567" placeholderTextColor={colors.faint} keyboardType="phone-pad" autoComplete="tel"
                style={[styles.input, okCustomer && styles.inputGood]} accessibilityLabel="Phone number" />
            </Field>
            <Field label="Network">
              <Chips options={billers.map((b) => b.short)} value={billerName} onChange={(v) => { setBillerShort(v); setPicked(true); }} />
              {!!guessed && billerName === guessed && <Text style={type.footnote}>Picked from the number. Change it if this line moved networks.</Text>}
            </Field>
          </>
        )}

        {catalog && !phoneish && (
          <>
            <Field label={category === 'electricity' ? 'Electricity company' : 'Provider'}>
              <Chips options={billers.map((b) => b.short)} value={billerName} onChange={(v) => { setBillerShort(v); setItemCode(''); }} column={category === 'electricity'} />
            </Field>
            {category === 'electricity' && biller && biller.items.length > 1 && (
              <Field label="Meter type"><Chips options={biller.items.map((i) => i.name)} value={item?.name ?? ''} onChange={(n) => setItemCode(biller.items.find((i) => i.name === n)?.code ?? '')} /></Field>
            )}
            <Field label={cat.customer}>
              <TextInput value={customer} onChangeText={(v) => setCustomer(v.replace(/\D/g, '').slice(0, 13))} placeholder={cat.customer} placeholderTextColor={colors.faint} keyboardType="number-pad"
                style={[styles.input, check.state === 'ok' && styles.inputGood, check.state === 'bad' && styles.inputBad]} accessibilityLabel={cat.customer} />
              {category === 'cable' && !itemKey && check.state !== 'ok' && <Text style={type.footnote}>Choose a plan below; the name is checked once both are in.</Text>}
              {check.state === 'checking' && <Text style={type.footnote}>Checking with {biller?.short}…</Text>}
              {check.state === 'ok' && <View><Text style={type.headline}>{check.name}</Text>{!!check.address && <Text style={type.footnote}>{check.address}</Text>}</View>}
              {check.state === 'bad' && <Text style={styles.err}>{check.message}</Text>}
            </Field>
          </>
        )}

        {catalog && (category === 'data' || category === 'cable') && (biller ? (
          <Field label="Plan">
            <View style={{ gap: 8 }}>
              {biller.items.map((i) => (
                <Pressable key={i.code} onPress={() => { tap(); setItemCode(i.code); }} style={[styles.plan, i.code === itemKey && styles.planOn]} accessibilityRole="radio" accessibilityState={{ selected: i.code === itemKey }}>
                  <View style={{ flex: 1 }}><Text style={type.headline}>{i.name}</Text>{!!i.validity && <Text style={type.footnote}>{i.validity}</Text>}</View>
                  <Text style={styles.planAmt}>{ngn(i.amountNgn ?? 0)}</Text>
                </Pressable>
              ))}
            </View>
          </Field>
        ) : <Text style={type.footnote}>{phoneish ? 'Enter the number or pick the network to see its plans.' : 'Choose a provider.'}</Text>)}

        {catalog && (category === 'airtime' || category === 'electricity') && (
          <Field label="Amount">
            <View style={[styles.input, styles.amountRow]}>
              <Text style={styles.nairaSign}>₦</Text>
              <TextInput value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ''))} placeholder="0" placeholderTextColor={colors.faint} keyboardType="decimal-pad" style={styles.amountInput} accessibilityLabel="Amount in naira" />
            </View>
            <View style={styles.presets}>
              {(category === 'airtime' ? [100, 200, 500, 1000, 2000] : [1000, 2000, 5000, 10000]).map((p) => (
                <Pressable key={p} onPress={() => { tap(); setAmount(String(p)); }} style={styles.preset}><Text style={styles.presetText}>{p.toLocaleString('en-NG')}</Text></Pressable>
              ))}
            </View>
            {!!amountProblem && <Text style={styles.err}>{amountProblem}</Text>}
          </Field>
        )}

        {ready && rate > 0 && (
          <View style={styles.est}>
            <Text style={type.footnote}>You pay about</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}><Text style={styles.estAmt}>{((amt + feeNgn) / rate).toLocaleString(undefined, { maximumFractionDigits: 4 })} </Text><Kesp size={15} weight="600" /></View>
          </View>
        )}
        {ready && feeNgn > 0 && <Text style={type.footnote}>Includes the {biller?.short} service fee of {ngn(feeNgn, 2)}.</Text>}
        {!!err && <Text style={styles.err}>{err}</Text>}
        {rate > 0 && <Text style={type.footnote}>Available {Number(balance).toLocaleString(undefined, { maximumFractionDigits: 6 })} K-ESP ≈ {ngn(Number(balance) * rate)}</Text>}
      </ScrollView>
      {foot(<Button label="Continue" disabled={!ready} loading={busy} onPress={review} />)}
    </KeyboardAvoidingView>
  );
}

function Sum({ o }: { o: BillOrder }) {
  return (
    <View style={styles.sum}>
      <View style={styles.sumIco}><Icon icon={BILL_ICONS[o.category]} size={24} color={colors.gold} /></View>
      <View style={{ flex: 1 }}><Text style={styles.sumAmt}>{ngn(o.amountNgn)}</Text><Text style={type.footnote}>{summary(o)}{o.itemName && o.category !== 'airtime' ? ` · ${o.itemName}` : ''}</Text></View>
    </View>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <View style={{ gap: 8 }}><Text style={styles.label}>{label}</Text>{children}</View>;
}

function Chips({ options, value, onChange, column }: { options: string[]; value: string; onChange: (v: string) => void; column?: boolean }) {
  return (
    <View style={[styles.chips, column && { flexDirection: 'column', flexWrap: 'nowrap' }]}>
      {options.map((o) => (
        <Pressable key={o} onPress={() => { tap(); onChange(o); }} style={[styles.chip, column && styles.chipRow, o === value && styles.chipOn]} accessibilityRole="radio" accessibilityState={{ selected: o === value }}>
          <Text style={[styles.chipText, o === value && { color: colors.gold }]}>{o}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Row({ k, v, sub, last }: { k: string; v: string; sub?: string; last?: boolean }) {
  return (
    <View style={[styles.row, !last && styles.divider]}>
      <Text style={type.eyebrow}>{k}</Text>
      <Text style={styles.rowVal}>{v}</Text>
      {!!sub && <Text style={type.footnote}>{sub}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24, gap: 18, flexGrow: 1 },
  center: { alignItems: 'center', justifyContent: 'center', paddingTop: 60 },
  foot: { paddingHorizontal: 22, paddingTop: 10 },
  label: { fontSize: 14, fontFamily: font.medium, color: colors.mute },
  input: { minHeight: 52, borderRadius: radius.md, borderWidth: 1, borderColor: colors.fieldBorder, backgroundColor: colors.surface, paddingHorizontal: 16, color: colors.ink, fontSize: 17, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
  inputGood: { borderColor: 'rgba(16,185,129,0.5)' },
  inputBad: { borderColor: 'rgba(239,68,68,0.5)' },
  amountRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  nairaSign: { color: colors.mute, fontSize: 20, fontFamily: font.medium },
  amountInput: { flex: 1, color: colors.ink, fontSize: 22, fontFamily: font.mono, fontVariant: ['tabular-nums'], paddingVertical: 12 },
  presets: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  preset: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.surface },
  presetText: { color: colors.ink, fontSize: 13, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { flexGrow: 1, minHeight: 46, paddingHorizontal: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.fieldBorder, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  chipRow: { flexGrow: 0, alignSelf: 'stretch', alignItems: 'flex-start' },
  chipOn: { borderColor: colors.gold, borderWidth: 1.5, backgroundColor: colors.goldSoft },
  chipText: { color: colors.ink2, fontSize: 15, fontFamily: font.medium },
  plan: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, padding: 14, borderRadius: radius.md, borderWidth: 1, borderColor: colors.fieldBorder, backgroundColor: colors.surface },
  planOn: { borderColor: colors.gold, borderWidth: 1.5, backgroundColor: colors.goldSoft },
  planAmt: { color: colors.ink, fontSize: 16, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
  est: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderRadius: radius.md, backgroundColor: colors.goldSoft },
  estAmt: { color: colors.ink, fontSize: 20, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
  err: { ...type.footnote, color: colors.down },
  sum: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  sumIco: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' },
  sumAmt: { color: colors.ink, fontSize: 32, fontFamily: font.regular, letterSpacing: -1, fontVariant: ['tabular-nums'] },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: 16, borderWidth: 1, borderColor: colors.lineSoft },
  row: { paddingVertical: 14, gap: 4 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowVal: { color: colors.ink, fontSize: 15, fontFamily: font.regular },
  notice: { padding: 14, borderRadius: radius.md, backgroundColor: colors.warningSoft },
  step: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  dot: { width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, borderColor: colors.fieldBorder, alignItems: 'center', justifyContent: 'center' },
  ok: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.upSoft, alignItems: 'center', justifyContent: 'center', marginTop: 12 },
  token: { alignSelf: 'stretch', alignItems: 'center', gap: 8, padding: 18, borderRadius: radius.lg, backgroundColor: colors.goldSoft, borderWidth: 1, borderColor: colors.goldLine },
  tokenText: { alignSelf: 'stretch', textAlign: 'center', color: colors.ink, fontSize: 20, fontFamily: font.code, letterSpacing: 0.5 },
  copyRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 },
});
