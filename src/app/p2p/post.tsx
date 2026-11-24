import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/Header';
import { Button } from '@/components/Button';
import { Chip, Esp, Label, MoneyField, SafeNote } from '@/components/P2PParts';
import { colors, font, radius, type } from '@/theme';
import { success } from '@/lib/haptics';
import { useSession } from '@/lib/wallet/session';
import { centsText, createAd, esp, getConfig, getMe, naira, toCents, type Config, type Profile } from '@/lib/p2p';

/* Post an ad at your own price. A sell ad then locks the Espees in escrow on the Espees payment page. */
export default function Post() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { wallet } = useSession();
  const [cfg, setCfg] = useState<Config>({ enabled: true, minNgn: 1000, maxNgn: 5_000_000, payWindows: [15, 30, 45, 60] });
  const [side, setSide] = useState<'sell' | 'buy'>('sell');
  const [price, setPrice] = useState(''); const [amount, setAmount] = useState('');
  const [min, setMin] = useState('1000'); const [max, setMax] = useState('');
  const [win, setWin] = useState(30); const [terms, setTerms] = useState('');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useEffect(() => { getConfig().then((c) => { if (c.enabled) { setCfg(c); setMin(String(c.minNgn ?? 1000)); } }); }, []);
  useEffect(() => {
    if (!wallet) return;
    const load = () => getMe(wallet).then((m) => setProfile(m.profile)).catch(() => setProfile({ completed: 0, cancelled: 0 }));
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [wallet]);

  if (!wallet) return <View style={styles.screen} />;
  const cents = toCents(amount) ?? 0;
  const p = Number(price), lo = Number(min), hi = Number(max);
  const worth = side === 'sell' && p > 0 ? (cents / 100) * p : 0;
  const problem = !(p > 0) ? 'Set your price.' : !(lo >= (cfg.minNgn ?? 0)) ? `The minimum per trade is at least ${naira(cfg.minNgn ?? 0)}.`
    : !(hi >= lo) ? 'Set a maximum at or above the minimum.' : hi > (cfg.maxNgn ?? Infinity) ? `The maximum per trade is ${naira(cfg.maxNgn ?? 0)}.`
    : side === 'sell' && cents <= 0 ? 'How many Espees are you selling?' : side === 'sell' && cfg.maxAdEsp && cents > cfg.maxAdEsp * 100 ? `Sell up to ${esp(cfg.maxAdEsp)} ESP per ad.`
    : side === 'sell' && worth < lo ? 'That amount is worth less than your minimum per trade.' : '';
  const needWallet = profile !== null && !profile.espeesWallet;
  const needBank = side === 'sell' && profile !== null && !profile.bank;

  const go = async () => {
    if (needWallet) { router.push('/p2p/wallet'); return; }
    if (needBank) { router.push('/p2p/bank'); return; }
    setBusy(true); setErr('');
    try {
      const r = await createAd(wallet, { side, price: String(p), minNgn: String(lo), maxNgn: String(hi), amountEsp: side === 'sell' ? centsText(cents) : undefined, payWindowMinutes: win, terms: terms.trim() || undefined });
      success();
      if (r.deposit) router.replace({ pathname: '/p2p/fund', params: { id: r.adId, payUrl: r.deposit.payUrl, amount: r.deposit.amount } });
      else router.back();
    } catch (e) { setErr(e instanceof Error ? e.message : 'That did not go through.'); setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title="Post an ad" onBack={() => router.back()} icon="close" inset={false} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.sides}>
          <Chip label="I want to sell" on={side === 'sell'} tone="down" onPress={() => setSide('sell')} />
          <Chip label="I want to buy" on={side === 'buy'} tone="up" onPress={() => setSide('buy')} />
        </View>
        <View><Label>Price per ESP</Label><MoneyField prefix="₦" big value={price} onChangeText={(v) => setPrice(v.replace(/[^0-9.]/g, ''))} placeholder="0.00" accessibilityLabel="Price in naira" /></View>
        {side === 'sell' && (
          <View>
            <Label>Amount to sell</Label>
            <MoneyField value={amount} onChangeText={(v) => setAmount(v.replace(/[^0-9.]/g, ''))} placeholder="0" suffix={<Esp size={13} />} accessibilityLabel="Amount of Espees" />
            {worth > 0 && <Text style={[type.footnote, { marginTop: 6 }]}>Worth {naira(worth)}</Text>}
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
        {needWallet && <Text style={[type.footnote, { color: colors.gold }]}>Add your Espees wallet first. Bought or unsold Espees go there.</Text>}
        {!needWallet && needBank && <Text style={[type.footnote, { color: colors.gold }]}>Add the bank account buyers pay into before you post a sell ad.</Text>}
        <SafeNote>{side === 'sell' ? `Next you lock ${cents > 0 ? centsText(cents) + ' ' : 'the '}ESP in escrow on the Espees payment page, so buyers can trade with you instantly. Close the ad any time to get back what hasn't sold.` : 'Sellers lock their Espees in escrow before you pay. You only pay once they are locked, and they land in your Espees wallet.'}</SafeNote>
        {!!price && !!problem && !needWallet && !needBank && <Text style={styles.err}>{problem}</Text>}
        {!!err && <Text style={styles.err}>{err}</Text>}
      </ScrollView>
      <View style={{ paddingHorizontal: 22, paddingBottom: Math.max(insets.bottom, 16) }}>
        <Button label={needWallet ? 'Add Espees wallet' : needBank ? 'Add bank account' : side === 'sell' ? 'Post and lock Espees' : 'Post buy ad'} loading={busy} disabled={!needWallet && !needBank && !!problem} onPress={go} />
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
