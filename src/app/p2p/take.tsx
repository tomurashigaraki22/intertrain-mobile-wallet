import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/Header';
import { Button } from '@/components/Button';
import { Kesp } from '@/components/Kesp';
import { RailSpinner } from '@/components/motion';
import { Avatar, Chip, Label, MoneyField, SafeNote, useFee, useNames } from '@/components/P2PParts';
import { colors, font, radius, type } from '@/theme';
import { success } from '@/lib/haptics';
import { fromBase } from '@/lib/wallet/core';
import { useSession } from '@/lib/wallet/session';
import { adCache, depositToEscrow, getAds, getMe, kesp, naira, openTrade, toMicro, type Ad } from '@/lib/p2p';

/* Taking an offer: type the naira, see the K-ESP, confirm. Selling into a buy offer moves the K-ESP into escrow first. */
export default function Take() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { adId } = useLocalSearchParams<{ adId: string }>();
  const { wallet } = useSession();
  const fee = useFee();
  const [ad, setAd] = useState<Ad | null>(adCache.get(adId) ?? null);
  const [ngnText, setNgnText] = useState('');
  const [balance, setBalance] = useState<string | null>(null);
  const [hasBank, setHasBank] = useState<boolean | null>(null);
  const [phase, setPhase] = useState<'form' | 'opening' | 'escrow'>('form');
  const [err, setErr] = useState('');
  const who = useNames(ad ? [ad.owner] : []);

  useEffect(() => {
    if (!ad) Promise.all([getAds('sell'), getAds('buy')]).then(() => setAd(adCache.get(adId) ?? null)).catch((e) => setErr(e.message));
    wallet?.balance().then(setBalance).catch(() => {});
    if (wallet) getMe(wallet).then((m) => setHasBank(!!m.profile.bank)).catch(() => setHasBank(false));
  }, [adId, wallet]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!wallet) return <View style={styles.screen} />;
  if (!ad) return <View style={styles.screen}><Header title="Offer" onBack={() => router.back()} icon="close" inset={false} /><View style={styles.center}>{err ? <Text style={styles.err}>{err}</Text> : <RailSpinner size={32} />}</View></View>;

  const buying = ad.side === 'sell';
  const price = Number(ad.price), min = Number(ad.minNgn), max = Number(ad.maxNgn);
  const n = Number(ngnText);
  const micro = Number.isFinite(n) && n > 0 ? BigInt(Math.floor((Math.round(n * 100) * 1e6) / Math.round(price * 100))) : 0n;
  const avail = ad.availableMicro ? BigInt(ad.availableMicro) : null;
  const bal = toMicro(balance ?? '0') ?? 0n;
  const problem = !ngnText ? '' : !(n >= min) ? `The minimum on this offer is ${naira(min)}.` : n > max ? `The maximum on this offer is ${naira(max)}.`
    : buying && avail != null && micro > avail ? `Only ${kesp(avail)} K-ESP is left on this offer.`
    : !buying && micro + fee > bal ? `You have ${Number(balance ?? 0).toLocaleString(undefined, { maximumFractionDigits: 6 })} K-ESP.` : '';
  const presets = [min, Math.round((min + max) / 2), max].filter((v, i, a) => v > 0 && a.indexOf(v) === i);

  const go = async () => {
    if (!buying && !hasBank) { router.push('/p2p/bank'); return; }
    setPhase('opening'); setErr('');
    try {
      const r = await openTrade(wallet, ad.adId, fromBase(micro, 6));
      if (r.deposit) { setPhase('escrow'); await depositToEscrow(wallet, 'trade', r.tradeId, r.deposit, fee); }
      success();
      router.replace({ pathname: '/p2p/trade', params: { id: r.tradeId } });
    } catch (e) { setErr(e instanceof Error ? e.message : 'That did not go through.'); setPhase('form'); }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title={buying ? 'Buy K-ESP' : 'Sell K-ESP'} onBack={() => router.back()} icon="close" inset={false} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.counter}>
          <Avatar label={who(ad.owner)} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{who(ad.owner)}</Text>
            <Text style={type.footnote}>{ad.ownerStats?.completed ?? 0} trades{ad.ownerStats?.completionRate != null ? ` · ${ad.ownerStats.completionRate}% completed` : ''}</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={styles.price}>{naira(ad.price)}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}><Text style={type.caption}>per </Text><Kesp size={11} color={colors.mute} weight="500" /></View>
          </View>
        </View>

        <View>
          <Label>{buying ? 'You pay' : 'You receive'}</Label>
          <MoneyField prefix="₦" big value={ngnText} onChangeText={(v) => setNgnText(v.replace(/[^0-9.]/g, ''))} placeholder="0" autoFocus accessibilityLabel="Amount in naira" />
          <View style={styles.chips}>{presets.map((v) => <Chip key={v} label={naira(v)} on={Number(ngnText) === v} onPress={() => setNgnText(String(v))} />)}</View>
          {!!problem && <Text style={styles.err}>{problem}</Text>}
        </View>

        <View style={styles.card}>
          <View style={[styles.row, styles.divider]}><Text style={type.eyebrow}>{buying ? 'You get' : 'You sell'}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}><Text style={styles.val}>{kesp(micro)} </Text><Kesp size={14} weight="600" /></View></View>
          <View style={[styles.row, styles.divider]}><Text style={type.eyebrow}>Limits</Text><Text style={styles.valSm}>{naira(min)} – {naira(max)}</Text></View>
          <View style={styles.row}><Text style={type.eyebrow}>Payment</Text><Text style={styles.valSm}>Bank transfer · {ad.payWindowMinutes} min</Text></View>
        </View>
        {!!ad.terms && <View style={styles.terms}><Text style={[type.footnote, { color: colors.ink }]}>“{ad.terms}”</Text></View>}
        {!buying && hasBank === false && <Text style={[type.footnote, { color: colors.gold }]}>Add the bank account the buyer pays into before you sell.</Text>}
        <SafeNote>{buying ? "The seller's K-ESP is already in escrow. You pay their bank, they release, and it lands in this wallet." : 'Your K-ESP goes into escrow now. Release it only once the naira is in your bank account.'}</SafeNote>
        {!!err && <Text style={styles.err}>{err}</Text>}
      </ScrollView>
      <View style={{ paddingHorizontal: 22, paddingBottom: Math.max(insets.bottom, 16) }}>
        <Button label={phase === 'escrow' ? 'Moving to escrow…' : !buying && hasBank === false ? 'Add bank account' : buying ? 'Buy now' : 'Sell now'}
          loading={phase !== 'form'} disabled={(!(micro > 0n) || !!problem) && !(!buying && hasBank === false)} onPress={go} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 20, paddingTop: 8, gap: 16, flexGrow: 1 },
  counter: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft },
  name: { color: colors.ink, fontFamily: font.semibold, fontSize: 16 },
  price: { color: colors.gold, fontFamily: font.monoBold, fontSize: 20, letterSpacing: -0.6 },
  chips: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: 16, borderWidth: 1, borderColor: colors.lineSoft },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, gap: 12 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  val: { color: colors.ink, fontSize: 16, fontFamily: font.mono },
  valSm: { color: colors.ink, fontSize: 13, fontFamily: font.mono },
  terms: { padding: 12, borderRadius: radius.md, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line },
  err: { ...type.footnote, color: colors.down, marginTop: 8 },
});
