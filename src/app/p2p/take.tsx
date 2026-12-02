import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/Header';
import { Button } from '@/components/Button';
import { RailSpinner } from '@/components/motion';
import { Avatar, Chip, Esp, Label, MoneyField, SafeNote, useNames } from '@/components/P2PParts';
import { colors, font, radius, type } from '@/theme';
import { success } from '@/lib/haptics';
import { short } from '@/lib/wallet/core';
import { useSession } from '@/lib/wallet/session';
import { adCache, centsText, esp, getAds, getMe, naira, openTrade, toCents, type Ad, type Profile } from '@/lib/p2p';

/* Taking an offer: type the naira, see the Espees, confirm. Selling into a buy offer locks the Espees in escrow next. */
export default function Take() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { adId } = useLocalSearchParams<{ adId: string }>();
  const { wallet } = useSession();
  const [ad, setAd] = useState<Ad | null>(adCache.get(adId) ?? null);
  const [ngnText, setNgnText] = useState('');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const who = useNames(ad ? [ad.owner] : []);

  useEffect(() => {
    if (!ad) Promise.all([getAds('sell'), getAds('buy')]).then(() => setAd(adCache.get(adId) ?? null)).catch((e) => setErr(e.message));
  }, [adId]); // eslint-disable-line react-hooks/exhaustive-deps
  // read again every few seconds, so details added on the setup screens count as soon as the user is back
  useEffect(() => {
    if (!wallet) return;
    const load = () => getMe(wallet).then((m) => setProfile(m.profile)).catch(() => setProfile({ completed: 0, cancelled: 0 }));
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [wallet]);

  if (!wallet) return <View style={styles.screen} />;
  if (!ad) return <View style={styles.screen}><Header title="Offer" onBack={() => router.back()} icon="close" inset={false} /><View style={styles.center}>{err ? <Text style={styles.err}>{err}</Text> : <RailSpinner size={32} />}</View></View>;

  const buying = ad.side === 'sell';
  const price = Number(ad.price), min = Number(ad.minNgn), max = Number(ad.maxNgn);
  const n = Number(ngnText);
  const cents = Number.isFinite(n) && n > 0 && price > 0 ? Math.floor((Math.round(n * 100) * 100) / Math.round(price * 100)) : 0;
  const avail = ad.available != null ? toCents(ad.available) : null;
  const problem = !ngnText ? '' : !(n >= min) ? `The minimum on this offer is ${naira(min)}.` : n > max ? `The maximum on this offer is ${naira(max)}.`
    : buying && avail != null && cents > avail ? `Only ${esp(ad.available)} ESP is left on this offer.` : '';
  const presets = [min, Math.round((min + max) / 2), max].filter((v, i, a) => v > 0 && a.indexOf(v) === i);
  const needWallet = profile !== null && !profile.espeesWallet;
  const needBank = !buying && profile !== null && !profile.bank;

  const go = async () => {
    if (needWallet) { router.push('/p2p/wallet'); return; }
    if (needBank) { router.push('/p2p/bank'); return; }
    setBusy(true); setErr('');
    try {
      const r = await openTrade(wallet, ad.adId, centsText(cents));
      success();
      router.replace({ pathname: '/p2p/trade', params: { id: r.tradeId } });
    } catch (e) { setErr(e instanceof Error ? e.message : 'That did not go through.'); setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title={buying ? 'Buy Espees' : 'Sell Espees'} onBack={() => router.back()} icon="close" inset={false} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.counter}>
          <Avatar label={who(ad.owner)} />
          <View style={{ flex: 1 }}>
            <Text style={styles.name}>{who(ad.owner)}</Text>
            <Text style={type.footnote}>{ad.ownerStats?.completed ?? 0} trades{ad.ownerStats?.completionRate != null ? ` · ${ad.ownerStats.completionRate}% completed` : ''}</Text>
          </View>
          <View style={{ alignItems: 'flex-end', gap: 4 }}>
            <Text style={styles.price}>{naira(ad.price)}</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><Text style={type.caption}>per</Text><Esp size={10} /></View>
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
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><Text style={styles.val}>{centsText(cents)}</Text><Esp /></View></View>
          <View style={[styles.row, styles.divider]}><Text style={type.eyebrow}>Limits</Text><Text style={styles.valSm}>{naira(min)} – {naira(max)}</Text></View>
          <View style={[styles.row, buying && !!profile?.espeesWallet && styles.divider]}><Text style={type.eyebrow}>Payment</Text><Text style={styles.valSm}>Bank transfer · {ad.payWindowMinutes} min</Text></View>
          {buying && !!profile?.espeesWallet && <View style={styles.row}><Text style={type.eyebrow}>Lands in</Text><Text style={styles.valSm}>{short(profile.espeesWallet, 6, 4)}</Text></View>}
        </View>
        {!!ad.terms && <View style={styles.terms}><Text style={[type.footnote, { color: colors.ink }]}>“{ad.terms}”</Text></View>}
        {needWallet && <Text style={[type.footnote, { color: colors.gold }]}>Add the Espees wallet you trade from first.</Text>}
        {!needWallet && needBank && <Text style={[type.footnote, { color: colors.gold }]}>Add the bank account the buyer pays into before you sell.</Text>}
        <SafeNote>{buying ? "The seller's Espees are already locked in escrow. You pay their bank, they release, and the Espees land in your Espees wallet." : 'Next you lock the Espees in escrow on the Espees payment page. Release only once the naira is in your bank account.'}</SafeNote>
        {!!err && <Text style={styles.err}>{err}</Text>}
      </ScrollView>
      <View style={{ paddingHorizontal: 22, paddingBottom: Math.max(insets.bottom, 16) }}>
        <Button label={needWallet ? 'Add Espees wallet' : needBank ? 'Add bank account' : buying ? 'Buy now' : 'Sell now'}
          loading={busy} disabled={!needWallet && !needBank && (!(cents > 0) || !!problem)} onPress={go} />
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
  price: { color: colors.gold, fontFamily: font.monoBold, fontVariant: ['tabular-nums'], fontSize: 20, letterSpacing: -0.6 },
  chips: { flexDirection: 'row', gap: 8, marginTop: 10, flexWrap: 'wrap' },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: 16, borderWidth: 1, borderColor: colors.lineSoft },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, gap: 12 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  val: { color: colors.ink, fontSize: 16, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
  valSm: { color: colors.ink, fontSize: 13, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
  terms: { padding: 12, borderRadius: radius.md, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line },
  err: { ...type.footnote, color: colors.down, marginTop: 8 },
});
