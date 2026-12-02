import { useCallback, useEffect, useState } from 'react';
import { KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { CheckmarkCircle02Icon, QrCode01Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { Ticket } from '@/components/Ticket';
import { FlapNumber, RailLoader, RailSpinner, Rise } from '@/components/motion';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/Header';
import { Button } from '@/components/Button';
import { PinPad } from '@/components/PinPad';
import { Kesp } from '@/components/Kesp';
import { colors, font, radius, type } from '@/theme';
import { success } from '@/lib/haptics';
import { confirmWithBiometrics } from '@/lib/biometrics';
import { checkPin } from '@/lib/wallet/storage';
import { client, DECIMALS, EXPLORER, NAMES_API, fromBase, short, toBase, tryNormalize } from '@/lib/wallet/core';
import { useSession } from '@/lib/wallet/session';
import { takeScan } from '@/lib/scan';

const NAME_RE = /^[a-z][a-z0-9_]{2,19}$/;
const isAddr = (s: string) => /^(wsk1|mna1|0x)/i.test(s.trim());

/* Send K-ESP to an address or an @username. Every send is approved with Face ID or the passcode. */
export default function Send() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { wallet, biometrics, addSent } = useSession();
  const params = useLocalSearchParams<{ to?: string; amount?: string }>();
  const [to, setTo] = useState(params.to ?? '');
  const [amt, setAmt] = useState(params.amount ?? '');
  useFocusEffect(useCallback(() => { const r = takeScan(); if (r) { setTo(r.to); if (r.amount) setAmt(r.amount); } }, []));
  const [balance, setBalance] = useState<string | null>(null);
  const [fee, setFee] = useState<bigint>(1n);
  const [named, setNamed] = useState<{ state: 'idle' | 'looking' | 'found' | 'missing'; address?: string; name?: string }>({ state: 'idle' });
  const [stage, setStage] = useState<'form' | 'review' | 'pin' | 'sending' | 'done'>('form');
  const [pin, setPin] = useState(''); const [shake, setShake] = useState(0);
  const [err, setErr] = useState(''); const [hash, setHash] = useState('');

  useEffect(() => {
    if (!wallet) return;
    wallet.balance().then(setBalance).catch(() => {});
    client.chainInfo().then((c) => c.fee_minimum && setFee(BigInt(c.fee_minimum))).catch(() => {});
  }, [wallet]);

  const byName = to.trim().length > 0 && !isAddr(to);
  useEffect(() => {
    if (!byName) { setNamed({ state: 'idle' }); return; }
    const n = to.trim().toLowerCase().replace(/^@/, '');
    if (!NAME_RE.test(n)) { setNamed({ state: 'missing' }); return; }
    let live = true; setNamed({ state: 'looking' });
    const t = setTimeout(() => fetch(`${NAMES_API}/${n}`).then((r) => (r.ok ? r.json() : null)).then((d) => live && setNamed(d?.address ? { state: 'found', address: d.address, name: n } : { state: 'missing' })).catch(() => live && setNamed({ state: 'missing' })), 350);
    return () => { live = false; clearTimeout(t); };
  }, [to, byName]);

  if (!wallet) return <View style={styles.screen} />;
  const dest = byName ? (named.state === 'found' ? named.address! : null) : tryNormalize(to.trim());
  const micro = /^\d+(\.\d{0,6})?$/.test(amt) ? toBase(amt, DECIMALS) : null;
  const balMicro = balance ? toBase(balance, DECIMALS) : 0n;
  const tooMuch = micro !== null && micro + fee > balMicro;
  const self = dest && dest === wallet.address;
  const valid = !!dest && !!micro && micro > 0n && !tooMuch && !self;

  const doSend = async () => {
    setStage('sending'); setErr('');
    try {
      const r = await wallet.transfer(dest!, amt, { fee });
      setHash(r.hash); addSent({ hash: r.hash, to: dest!, amount: amt, at: Date.now() }); success(); setStage('done');
    } catch (e) { setErr(e instanceof Error ? e.message : 'The send failed.'); setStage('review'); }
  };
  const approve = async () => {
    if (biometrics && (await confirmWithBiometrics(`Send ${amt} K-ESP`))) { doSend(); return; }
    setPin(''); setStage('pin');
  };
  // checked as the sixth digit lands (this used to be an effect placed after an early return, which broke the rules of hooks)
  const onPin = (v: string) => {
    setPin(v);
    if (v.length !== 6) return;
    checkPin(v).then((r) => { if (r.ok) doSend(); else { setShake((s) => s + 1); setPin(''); setErr(r.waitSeconds ? `Wait ${r.waitSeconds}s and try again.` : 'Wrong passcode'); } });
  };

  if (stage === 'done') return (
    <View style={[styles.screen, { paddingTop: 40, paddingBottom: Math.max(insets.bottom, 16) }]}>
      <View style={{ paddingHorizontal: 16 }}>
        <Ticket eyebrow="Sent · Confirmed" title={<View style={styles.bigAmt}><Text style={styles.bigNum}>{Number(amt).toLocaleString(undefined, { maximumFractionDigits: 6 })}</Text><Kesp size={20} weight="600" /></View>}
          stub={[['To', named.name ? `@${named.name}` : short(dest!, 8, 6)], ['Fee', `${fromBase(fee, DECIMALS)} K-ESP`], ['Tx', short(hash, 8, 6)]]}>
          <Text style={[type.sub, { marginTop: 6 }]}>≈ {Number(amt).toLocaleString(undefined, { style: 'currency', currency: 'USD' })}</Text>
        </Ticket>
      </View>
      <View style={{ position: 'absolute', left: 22, right: 22, bottom: Math.max(insets.bottom, 16), gap: 12 }}>
        <Button label="View on explorer" variant="secondary" onPress={() => Linking.openURL(`${EXPLORER}/tx/${hash}`)} />
        <Button label="Done" onPress={() => router.back()} />
      </View>
    </View>
  );

  if (stage === 'sending') return (
    <View style={[styles.screen, styles.center]}>
      <View style={{ alignItems: 'center', justifyContent: 'center' }}>
        <RailLoader width={210} height={130} r={40} stroke={3} trains={2} lap={2200} length={0.14} />
        <View style={StyleSheet.absoluteFill}><View style={[styles.center, { flex: 1 }]}><Text style={styles.sendingAmt}>{Number(amt).toLocaleString(undefined, { maximumFractionDigits: 6 })}</Text><Text style={type.eyebrow}>K-ESP en route</Text></View></View>
      </View>
      <Text style={[type.sub, { marginTop: 26 }]}>Sending and confirming on Intertrain…</Text>
    </View>
  );

  if (stage === 'pin') return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 24) }]}>
      <Header onBack={() => setStage('review')} inset={false} />
      <View style={{ alignItems: 'center', marginTop: 20, marginBottom: 40 }}><Rise><Text style={type.title2}>Enter passcode</Text></Rise><Text style={[type.sub, { marginTop: 8, color: err ? colors.down : colors.mute }]}>{err || 'To approve this send'}</Text></View>
      <PinPad value={pin} onChange={onPin} shake={shake} />
    </View>
  );

  if (stage === 'review') return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <Header title="Confirm send" onBack={() => setStage('form')} inset={false} />
      <View style={styles.body}>
        <Text style={[type.eyebrow, { textAlign: 'center', marginTop: 18 }]}>You are sending</Text>
        <View style={[styles.bigAmt, { marginTop: 8 }]}><Text style={styles.bigNum}>−</Text><FlapNumber value={Number(amt).toLocaleString(undefined, { maximumFractionDigits: 6 })} height={50} style={styles.bigNum} /><Kesp size={22} weight="600" /></View>
        <Text style={[type.sub, { textAlign: 'center' }]}>≈ {Number(amt).toLocaleString(undefined, { style: 'currency', currency: 'USD' })}</Text>
        <View style={styles.card}>
          <Row k="From" v={short(wallet.address, 10, 6)} />
          <Row k="To" v={named.name ? `@${named.name}` : short(dest!, 10, 6)} sub={named.name ? short(dest!, 10, 6) : undefined} />
          <Row k="Network" v="Intertrain" />
          <Row k="Network fee" v={`${fromBase(fee, DECIMALS)} K-ESP`} last />
        </View>
        {!!err && <Text style={styles.err}>{err}</Text>}
      </View>
      <View style={{ paddingHorizontal: 22 }}><Button label="Confirm" onPress={approve} /></View>
    </View>
  );

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title="Send" onBack={() => router.back()} icon="close" inset={false} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Recipient</Text>
        <View style={styles.field}>
          <TextInput value={to} onChangeText={setTo} placeholder="Address or @username" placeholderTextColor={colors.faint} autoCapitalize="none" autoCorrect={false} spellCheck={false} style={styles.input} accessibilityLabel="Recipient" />
          {named.state === 'looking' && <RailSpinner size={20} />}
          {(named.state === 'found' || (!byName && dest)) && <Icon icon={CheckmarkCircle02Icon} size={22} color={colors.up} />}
          <Pressable onPress={() => router.push({ pathname: '/scan', params: { from: 'send' } })} hitSlop={8} style={styles.scanBtn} accessibilityRole="button" accessibilityLabel="Scan QR code"><Icon icon={QrCode01Icon} size={20} color={colors.gold} /></Pressable>
        </View>
        {named.state === 'found' && <Text style={styles.help}>@{named.name} · {short(named.address!, 10, 6)}</Text>}
        {byName && named.state === 'missing' && <Text style={styles.err}>No one has that username.</Text>}
        {!byName && to.length > 6 && !dest && <Text style={styles.err}>That isn't a valid Intertrain address.</Text>}
        {self && <Text style={styles.err}>That's your own address.</Text>}

        <Text style={[styles.label, { marginTop: 18 }]}>Amount</Text>
        <View style={styles.field}>
          <TextInput value={amt} onChangeText={(v) => setAmt(v.replace(',', '.').replace(/[^0-9.]/g, ''))} placeholder="0" placeholderTextColor={colors.faint} keyboardType="decimal-pad" style={[styles.input, { fontSize: 26, fontFamily: font.monoBold, fontVariant: ['tabular-nums'], letterSpacing: -1 }]} accessibilityLabel="Amount" />
          <Kesp size={16} color={colors.mute} weight="600" />
          <Pressable onPress={() => { const m = balMicro > fee ? balMicro - fee : 0n; setAmt(fromBase(m, DECIMALS)); }} style={styles.max} accessibilityRole="button"><Text style={styles.maxText}>Max</Text></Pressable>
        </View>
        <Text style={[styles.help, tooMuch && { color: colors.down }]}>{tooMuch ? 'Not enough to cover the amount and fee.' : `Available ${balance === null ? '—' : Number(balance).toLocaleString(undefined, { maximumFractionDigits: 6 })} K-ESP`}</Text>
      </ScrollView>
      <View style={{ paddingHorizontal: 22, paddingBottom: Math.max(insets.bottom, 16) }}><Button label="Continue" disabled={!valid} onPress={() => { setErr(''); setStage('review'); }} /></View>
    </KeyboardAvoidingView>
  );
}

function Row({ k, v, sub, last }: { k: string; v: string; sub?: string; last?: boolean }) {
  return (
    <View style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line }]}>
      <Text style={type.eyebrow}>{k}</Text>
      <View style={{ alignItems: 'flex-end' }}><Text style={styles.rowVal}>{v}</Text>{sub && <Text style={type.caption}>{sub}</Text>}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 20, paddingTop: 12, gap: 8, flexGrow: 1 },
  label: { ...type.eyebrow, marginLeft: 4, marginBottom: 2 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: 16, minHeight: 62, borderWidth: 1, borderColor: colors.lineSoft },
  input: { flex: 1, minWidth: 0, color: colors.ink, fontSize: 16, fontFamily: font.mono, fontVariant: ['tabular-nums'], paddingVertical: 16 },
  scanBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' },
  rowVal: { color: colors.ink, fontSize: 14, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
  sendingAmt: { color: colors.ink, fontSize: 26, fontFamily: font.monoBold, fontVariant: ['tabular-nums'], letterSpacing: -1, marginBottom: 4 },
  help: { ...type.footnote, marginLeft: 4 },
  err: { ...type.footnote, color: colors.down, marginLeft: 4 },
  max: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.goldSoft },
  maxText: { color: colors.gold, fontFamily: font.bold, fontSize: 14 },
  bigAmt: { flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-start', gap: 6, marginTop: 20 },
  bigNum: { color: colors.ink, fontSize: 40, lineHeight: 50, fontFamily: font.monoBold, fontVariant: ['tabular-nums'], letterSpacing: -2 },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: 16, marginTop: 24, borderWidth: 1, borderColor: colors.lineSoft },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 15 },
});
