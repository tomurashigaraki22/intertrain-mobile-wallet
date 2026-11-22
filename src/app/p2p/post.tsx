import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/Header';
import { Button } from '@/components/Button';
import { Kesp } from '@/components/Kesp';
import { Chip, Label, MoneyField, SafeNote, useFee } from '@/components/P2PParts';
import { colors, font, radius, type } from '@/theme';
import { success } from '@/lib/haptics';
import { fromBase } from '@/lib/wallet/core';
import { useSession } from '@/lib/wallet/session';
import { createAd, depositToEscrow, getConfig, getMe, kesp, naira, toMicro, type Config } from '@/lib/p2p';

/* Post an ad at your own price. A sell ad locks the K-ESP in escrow straight away, so buyers can trade instantly. */
export default function Post() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { wallet } = useSession();
  const fee = useFee();
  const [cfg, setCfg] = useState<Config>({ enabled: true, minNgn: 1000, maxNgn: 5_000_000, payWindows: [15, 30, 45, 60] });
  const [side, setSide] = useState<'sell' | 'buy'>('sell');
  const [price, setPrice] = useState(''); const [amount, setAmount] = useState('');
  const [min, setMin] = useState('1000'); const [max, setMax] = useState('');
  const [win, setWin] = useState(30); const [terms, setTerms] = useState('');
  const [balance, setBalance] = useState<string | null>(null);
  const [hasBank, setHasBank] = useState<boolean | null>(null);
  const [phase, setPhase] = useState<'form' | 'posting' | 'escrow'>('form');
  const [err, setErr] = useState('');

  useEffect(() => {
    getConfig().then((c) => { if (c.enabled) { setCfg(c); setMin(String(c.minNgn ?? 1000)); } });
    wallet?.balance().then(setBalance).catch(() => {});
    if (wallet) getMe(wallet).then((m) => setHasBank(!!m.profile.bank)).catch(() => setHasBank(false));
  }, [wallet]);

  if (!wallet) return <View style={styles.screen} />;
  const micro = toMicro(amount) ?? 0n;
  const bal = toMicro(balance ?? '0') ?? 0n;
  const p = Number(price), lo = Number(min), hi = Number(max);
  const worth = side === 'sell' && p > 0 ? Number(fromBase(micro, 6)) * p : 0;
  const problem = !(p > 0) ? 'Set your price.' : !(lo >= (cfg.minNgn ?? 0)) ? `The minimum per trade is at least ${naira(cfg.minNgn ?? 0)}.`
    : !(hi >= lo) ? 'Set a maximum at or above the minimum.' : hi > (cfg.maxNgn ?? Infinity) ? `The maximum per trade is ${naira(cfg.maxNgn ?? 0)}.`
    : side === 'sell' && micro <= 0n ? 'How much K-ESP are you selling?' : side === 'sell' && micro + fee > bal ? `You have ${Number(balance ?? 0).toLocaleString(undefined, { maximumFractionDigits: 6 })} K-ESP.`
    : side === 'sell' && worth < lo ? 'That amount is worth less than your minimum per trade.' : '';
  const needBank = side === 'sell' && hasBank === false;

  const go = async () => {
    if (needBank) { router.push('/p2p/bank'); return; }
    setPhase('posting'); setErr('');
    try {
      const r = await createAd(wallet, { side, price: String(p), minNgn: String(lo), maxNgn: String(hi), amountKesp: side === 'sell' ? fromBase(micro, 6) : undefined, payWindowMinutes: win, terms: terms.trim() || undefined });
      if (r.deposit) { setPhase('escrow'); await depositToEscrow(wallet, 'ad', r.adId, r.deposit, fee); }
      success(); router.back();
    } catch (e) { setErr(e instanceof Error ? e.message : 'That did not go through.'); setPhase('form'); }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title="Post an ad" onBack={() => router.back()} icon="close" inset={false} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.sides}>
          <Chip label="I want to sell" on={side === 'sell'} tone="down" onPress={() => setSide('sell')} />
          <Chip label="I want to buy" on={side === 'buy'} tone="up" onPress={() => setSide('buy')} />
        </View>
        <View><Label>Price per K-ESP</Label><MoneyField prefix="₦" big value={price} onChangeText={(v) => setPrice(v.replace(/[^0-9.]/g, ''))} placeholder="0.00" accessibilityLabel="Price in naira" /></View>
        {side === 'sell' && (
          <View>
            <Label>Amount to sell</Label>
            <MoneyField value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ''))} placeholder="0" suffix={<Kesp size={16} color={colors.mute} weight="600" />} accessibilityLabel="Amount of K-ESP" />
            <Text style={[type.footnote, { marginTop: 6 }]}>Available {balance === null ? '—' : Number(balance).toLocaleString(undefined, { maximumFractionDigits: 6 })} K-ESP{worth > 0 ? ` · worth ${naira(worth)}` : ''}</Text>
          </View>
        )}
        <View style={styles.two}>
          <View style={{ flex: 1 }}><Label>Min per trade</Label><MoneyField prefix="₦" value={min} onChangeText={(v) => setMin(v.replace(/[^0-9.]/g, ''))} accessibilityLabel="Minimum per trade" /></View>
          <View style={{ flex: 1 }}><Label>Max per trade</Label><MoneyField prefix="₦" value={max} onChangeText={(v) => setMax(v.replace(/[^0-9.]/g, ''))} placeholder={String(cfg.maxNgn ?? '')} accessibilityLabel="Maximum per trade" /></View>
        </View>
        <View>
          <Label>Time to pay</Label>
          <View style={styles.sides}>{(cfg.payWindows ?? [15, 30, 45, 60]).map((w) => <Chip key={w} label={`${w} min`} on={win === w} onPress={() => setWin(w)} />)}</View>
        </View>
        <View>
          <Label>Terms (optional)</Label>
          <TextInput value={terms} onChangeText={(v) => setTerms(v.slice(0, 500))} placeholder="e.g. Third-party payments are refused." placeholderTextColor={colors.faint} multiline style={styles.terms} />
        </View>
        {needBank && <Text style={[type.footnote, { color: colors.gold }]}>Add the bank account buyers pay into before you post a sell ad.</Text>}
        <SafeNote>{side === 'sell' ? `Your ${micro > 0n ? kesp(micro) + ' ' : ''}K-ESP moves into escrow now, so buyers can trade with you instantly. Close the ad any time to get back what hasn't sold.` : 'Sellers lock their K-ESP in escrow before you pay. You only pay once it is locked.'}</SafeNote>
        {!!price && !!problem && !needBank && <Text style={styles.err}>{problem}</Text>}
        {!!err && <Text style={styles.err}>{err}</Text>}
      </ScrollView>
      <View style={{ paddingHorizontal: 22, paddingBottom: Math.max(insets.bottom, 16) }}>
        <Button label={phase === 'escrow' ? 'Moving to escrow…' : needBank ? 'Add bank account' : side === 'sell' ? 'Post and lock in escrow' : 'Post buy ad'} loading={phase !== 'form'} disabled={!needBank && !!problem} onPress={go} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 20, paddingTop: 8, gap: 18, flexGrow: 1 },
  sides: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  two: { flexDirection: 'row', gap: 10 },
  terms: { minHeight: 70, color: colors.ink, fontFamily: font.regular, fontSize: 15, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, textAlignVertical: 'top' },
  err: { ...type.footnote, color: colors.down },
});
