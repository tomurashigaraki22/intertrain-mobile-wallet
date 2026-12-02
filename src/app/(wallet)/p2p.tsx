import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Add01Icon, ArrowRight01Icon, BankIcon, Clock01Icon, Shield01Icon, Wallet01Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { RailSpinner } from '@/components/motion';
import { Avatar, Esp, SafeNote, useNames } from '@/components/P2PParts';
import { colors, font, radius, type } from '@/theme';
import { select, tap } from '@/lib/haptics';
import { useSession } from '@/lib/wallet/session';
import { OPEN, STATUS, adAction, esp, getAds, getConfig, getMe, naira, signIn, type Ad, type Config, type Me } from '@/lib/p2p';
import { short } from '@/lib/wallet/core';

/* Two-way switch with an inchworm indicator, the same motion as the home segments and the tab bar. */
function Switch<T extends string>({ value, options, onChange, tone }: { value: T; options: [T, string][]; onChange: (v: T) => void; tone?: (v: T) => string }) {
  const [w, setW] = useState(0);
  const idx = Math.max(0, options.findIndex(([v]) => v === value));
  const n = options.length;
  const L = useSharedValue(idx / n), R = useSharedValue((idx + 1) / n);
  useEffect(() => {
    const l = idx / n, r = (idx + 1) / n;
    const lead = { duration: 240, easing: Easing.bezier(0.5, 0, 0.2, 1) }, trail = { duration: 400, easing: Easing.bezier(0.6, 0, 0.1, 1) };
    if (l > L.value) { R.value = withTiming(r, lead); L.value = withDelay(80, withTiming(l, trail)); } else { L.value = withTiming(l, lead); R.value = withDelay(80, withTiming(r, trail)); }
  }, [idx, n, L, R]);
  const ind = useAnimatedStyle(() => ({ left: L.value * w + 4, width: (R.value - L.value) * w - 8 }));
  const fill = tone ? tone(value) : colors.surface3;
  return (
    <View style={styles.switch} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Animated.View style={[styles.switchInd, { backgroundColor: fill }, ind]} />
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable key={v} onPress={() => { select(); onChange(v); }} style={styles.switchItem} accessibilityRole="tab" accessibilityState={{ selected: on }}>
            <Text style={[styles.switchText, on && { color: tone ? colors.onGold : colors.ink }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* One line on the board: who, the price in mono like a departure time, limits and the pay window as the platform. */
function OfferRow({ ad, who, verb, onPress }: { ad: Ad; who: string; verb: 'Buy' | 'Sell'; onPress: () => void }) {
  const tint = verb === 'Buy' ? colors.up : colors.down;
  return (
    <Pressable onPress={() => { tap(); onPress(); }} style={({ pressed }) => [styles.offer, pressed && { backgroundColor: colors.surface2 }]} accessibilityRole="button"
      accessibilityLabel={`${verb} from ${who} at ${naira(ad.price)} per Espee`}>
      <View style={styles.offerTop}>
        <Avatar label={who} size={30} />
        <View style={{ flex: 1 }}>
          <Text style={styles.who} numberOfLines={1}>{who}</Text>
          <Text style={styles.stats}>{ad.ownerStats?.completed ?? 0} trades{ad.ownerStats?.completionRate != null ? ` · ${ad.ownerStats.completionRate}%` : ''}</Text>
        </View>
        <View style={styles.platform}><Icon icon={Clock01Icon} size={12} color={colors.mute} /><Text style={styles.platformText}>{ad.payWindowMinutes}m</Text></View>
      </View>
      <View style={styles.offerMid}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
          <Text style={styles.price}>{naira(ad.price)}</Text>
          <View style={{ paddingBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 4 }}><Text style={styles.per}>/</Text><Esp size={10} /></View>
        </View>
        <View style={[styles.cta, { backgroundColor: tint }]}><Text style={styles.ctaText}>{verb}</Text></View>
      </View>
      <View style={styles.offerFoot}>
        <View style={{ flex: 1.4 }}><Text style={type.eyebrow}>Limit</Text><Text style={styles.footVal}>{naira(ad.minNgn)} – {naira(ad.maxNgn)}</Text></View>
        {ad.available != null ? <View style={{ flex: 1, alignItems: 'flex-end' }}><Text style={type.eyebrow}>Available</Text><Text style={styles.footVal}>{esp(ad.available)} ESP</Text></View> : null}
      </View>
    </Pressable>
  );
}

/* P2P: trade Espees for naira with other people. Market board on one side, your trades and ads on the other. */
export default function P2P() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { wallet } = useSession();
  const [cfg, setCfg] = useState<Config | null>(null);
  const [view, setView] = useState<'market' | 'mine'>('market');
  const [side, setSide] = useState<'buy' | 'sell'>('buy');
  // offers are kept with the side they were loaded for, so switching sides shows a spinner, never the other board
  const [board_, setBoard] = useState<{ side: 'buy' | 'sell'; ads: Ad[] } | null>(null);
  const ads = board_?.side === side ? board_.ads : null;
  const [me, setMe] = useState<Me | null>(null);
  const [err, setErr] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const who = useNames([...(ads ?? []).map((a) => a.owner), ...(me?.trades ?? []).flatMap((t) => [t.seller, t.buyer])]);

  const loadAds = useCallback(() => getAds(side === 'buy' ? 'sell' : 'buy').then((a) => { setBoard({ side, ads: a }); setErr(''); }).catch((e) => setErr(e.message)), [side]);
  const loadMe = useCallback(() => (wallet ? getMe(wallet).then(setMe).catch((e) => setErr(e.message)) : Promise.resolve()), [wallet]);

  useEffect(() => {
    getConfig().then((c) => {
      setCfg(c);
      if (c.enabled && wallet) signIn(wallet).then(loadMe).catch((e) => setErr(e.message));
    });
  }, [wallet]); // eslint-disable-line react-hooks/exhaustive-deps
  // fresh whenever the tab comes back into view, and every 12 s while it is open
  useFocusEffect(useCallback(() => {
    if (!cfg?.enabled) return;
    loadAds(); loadMe();
    const t = setInterval(() => { loadAds(); loadMe(); }, 12000);
    return () => clearInterval(t);
  }, [cfg, loadAds, loadMe]));
  const refresh = async () => { setRefreshing(true); await Promise.all([loadAds(), loadMe()]); setRefreshing(false); };

  if (!wallet) return <View style={styles.screen} />;
  const head = (
    <View style={[styles.head, { paddingTop: insets.top + 6 }]}>
      <View>
        <Text style={type.eyebrow}>Naira · person to person</Text>
        <Text style={type.title}>P2P</Text>
      </View>
      {cfg?.enabled && (
        <Pressable onPress={() => { tap(); router.push('/p2p/post'); }} style={({ pressed }) => [styles.post, pressed && { backgroundColor: colors.surface3 }]} accessibilityRole="button" accessibilityLabel="Post an ad">
          <Icon icon={Add01Icon} size={18} color={colors.gold} /><Text style={styles.postText}>Post ad</Text>
        </Pressable>
      )}
    </View>
  );
  if (!cfg) return <View style={styles.screen}>{head}<View style={styles.center}><RailSpinner size={34} /></View></View>;
  if (!cfg.enabled) return (
    <View style={styles.screen}>{head}
      <View style={styles.center}>
        <View style={styles.emptyIcon}><Icon icon={Shield01Icon} size={26} color={colors.gold} /></View>
        <Text style={type.title2}>P2P opens soon</Text>
        <Text style={[type.sub, { textAlign: 'center', maxWidth: 280 }]}>Buy and sell Espees for naira with other people, every trade protected by escrow.</Text>
      </View>
    </View>
  );

  const open = (me?.trades ?? []).filter((t) => OPEN.includes(t.status));
  const past = (me?.trades ?? []).filter((t) => !OPEN.includes(t.status));
  const board = (ads ?? []).filter((a) => !a.mine);
  const verb = side === 'buy' ? 'Buy' : 'Sell';

  return (
    <View style={styles.screen}>
      {head}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 120, gap: 14 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.gold} />}>
        {open.length > 0 && (
          <Pressable onPress={() => { tap(); router.push({ pathname: '/p2p/trade', params: { id: open[0].tradeId } }); }} style={styles.live} accessibilityRole="button">
            <View style={styles.liveDot} />
            <View style={{ flex: 1 }}>
              <Text style={styles.liveTitle}>{open.length === 1 ? 'Trade in progress' : `${open.length} trades in progress`}</Text>
              <Text style={type.footnote}>{STATUS[open[0].status]} · {naira(open[0].ngn)}</Text>
            </View>
            <Icon icon={ArrowRight01Icon} size={20} color={colors.gold} />
          </Pressable>
        )}

        <Switch value={view} onChange={setView} options={[['market', 'Market'], ['mine', open.length ? `Mine · ${open.length}` : 'Mine']]} />

        {view === 'market' ? (
          <>
            <Switch value={side} onChange={setSide} options={[['buy', 'Buy Espees'], ['sell', 'Sell Espees']]} tone={(v) => (v === 'buy' ? colors.up : colors.down)} />
            <View style={styles.boardHead}>
              <Text style={type.eyebrow}>{side === 'buy' ? 'Sellers · cheapest first' : 'Buyers · best price first'}</Text>
              <Text style={type.eyebrow}>{board.length}</Text>
            </View>
            {ads === null ? <View style={styles.center}><RailSpinner size={30} /></View>
              : board.length === 0 ? (
                <View style={[styles.center, { paddingTop: 30 }]}>
                  <Text style={type.headline}>No offers on the board</Text>
                  <Text style={[type.sub, { textAlign: 'center', maxWidth: 260 }]}>{side === 'buy' ? 'Nobody is selling right now.' : 'Nobody is buying right now.'} Post an ad and set the price yourself.</Text>
                  <Pressable onPress={() => router.push('/p2p/post')} style={styles.ghost}><Text style={styles.ghostText}>Post an ad</Text></Pressable>
                </View>
              ) : board.map((a) => <OfferRow key={a.adId} ad={a} who={who(a.owner)} verb={verb} onPress={() => router.push({ pathname: '/p2p/take', params: { adId: a.adId } })} />)}
            <SafeNote>Every trade is escrowed. The seller's Espees are locked before you pay and sent to your Espees wallet only when they confirm your transfer. Disputes go to WorldStreet support.</SafeNote>
          </>
        ) : (
          <>
            <Pressable onPress={() => router.push('/p2p/wallet')} style={({ pressed }) => [styles.bank, pressed && { backgroundColor: colors.surface2 }]} accessibilityRole="button">
              <View style={styles.bankIcon}><Icon icon={Wallet01Icon} size={20} color={colors.gold} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.who}>{me?.profile.espeesWallet ? short(me.profile.espeesWallet, 8, 6) : 'Add your Espees wallet'}</Text>
                <Text style={type.footnote}>{me?.profile.espeesWallet ? 'Your Espees wallet. Bought Espees land here.' : 'Needed to trade. Espees you buy land here.'}</Text>
              </View>
              <Icon icon={ArrowRight01Icon} size={18} color={colors.mute} />
            </Pressable>
            <Pressable onPress={() => router.push('/p2p/bank')} style={({ pressed }) => [styles.bank, pressed && { backgroundColor: colors.surface2 }]} accessibilityRole="button">
              <View style={styles.bankIcon}><Icon icon={BankIcon} size={20} color={colors.gold} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.who}>{me?.profile.bank ? `${me.profile.bank.bankName} ··${me.profile.bank.accountNumber.slice(-4)}` : 'Add your bank account'}</Text>
                <Text style={type.footnote}>{me?.profile.bank ? me.profile.bank.accountName : 'Needed to sell. Buyers pay you here.'}</Text>
              </View>
              <Icon icon={ArrowRight01Icon} size={18} color={colors.mute} />
            </Pressable>

            <View style={styles.boardHead}><Text style={type.eyebrow}>Trades</Text><Text style={type.eyebrow}>{me?.trades.length ?? 0}</Text></View>
            {me?.trades.length ? (
              <View style={styles.list}>
                {[...open, ...past].map((t, i, all) => (
                  <Pressable key={t.tradeId} onPress={() => { tap(); router.push({ pathname: '/p2p/trade', params: { id: t.tradeId } }); }} style={[styles.tradeRow, i < all.length - 1 && styles.divider]} accessibilityRole="button">
                    <View style={[styles.roleTag, { backgroundColor: t.role === 'buyer' ? colors.upSoft : colors.downSoft }]}><Text style={[styles.roleText, { color: t.role === 'buyer' ? colors.up : colors.down }]}>{t.role === 'buyer' ? 'B' : 'S'}</Text></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.who}>{t.role === 'buyer' ? 'Buy' : 'Sell'} {esp(t.amount)} ESP</Text>
                      <Text style={[type.footnote, OPEN.includes(t.status) && { color: colors.gold }]} numberOfLines={1}>{STATUS[t.status]} · {who(t.role === 'buyer' ? t.seller : t.buyer)}</Text>
                    </View>
                    <Text style={styles.footVal}>{naira(t.ngn)}</Text>
                  </Pressable>
                ))}
              </View>
            ) : <Text style={styles.note}>Your trades will show up here.</Text>}

            <View style={styles.boardHead}><Text style={type.eyebrow}>My ads</Text><Text style={type.eyebrow}>{me?.ads.length ?? 0}</Text></View>
            {me?.ads.length ? (
              <View style={styles.list}>
                {me.ads.map((a, i) => (
                  <View key={a.adId} style={[styles.tradeRow, i < me.ads.length - 1 && styles.divider]}>
                    <View style={[styles.roleTag, { backgroundColor: a.side === 'sell' ? colors.downSoft : colors.upSoft }]}><Text style={[styles.roleText, { color: a.side === 'sell' ? colors.down : colors.up }]}>{a.side === 'sell' ? 'S' : 'B'}</Text></View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.who}>{a.side === 'sell' ? 'Selling' : 'Buying'} at {naira(a.price)}</Text>
                      <Text style={type.footnote} numberOfLines={1}>{a.status === 'funding' ? `Lock ${esp(a.total)} ESP to go live` : a.status === 'paused' ? 'Paused' : a.side === 'sell' ? `${esp(a.available)} ESP left` : `${naira(a.minNgn)}–${naira(a.maxNgn)}`}</Text>
                    </View>
                    {a.status === 'funding' && <Pressable onPress={() => { tap(); router.push({ pathname: '/p2p/fund', params: { id: a.adId, payUrl: a.payUrl ?? '', amount: a.total ?? '0' } }); }} style={styles.mini}><Text style={[styles.miniText, { color: colors.gold }]}>Lock</Text></Pressable>}
                    {a.status !== 'funding' && <Pressable onPress={() => { tap(); adAction(wallet, a.adId, a.status === 'paused' ? 'resume' : 'pause').then(loadMe).catch((e) => setErr(e.message)); }} style={styles.mini}><Text style={styles.miniText}>{a.status === 'paused' ? 'Resume' : 'Pause'}</Text></Pressable>}
                    <Pressable onPress={() => Alert.alert('Close this ad?', a.side === 'sell' ? 'Unsold Espees go back to your Espees wallet.' : 'Buyers will no longer see it.', [{ text: 'Keep', style: 'cancel' }, { text: 'Close ad', style: 'destructive', onPress: () => adAction(wallet, a.adId, 'close').then(loadMe).catch((e) => setErr(e.message)) }])} style={styles.mini}>
                      <Text style={[styles.miniText, { color: colors.down }]}>Close</Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            ) : <Text style={styles.note}>Post an ad to buy or sell Espees at your own price.</Text>}
          </>
        )}
        {!!err && <Text style={styles.err} onPress={() => setErr('')}>{err}</Text>}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  head: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', paddingHorizontal: 20, paddingBottom: 14 },
  post: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.goldLine },
  postText: { color: colors.gold, fontFamily: font.semibold, fontSize: 14 },
  center: { alignItems: 'center', justifyContent: 'center', gap: 10, paddingVertical: 40 },
  emptyIcon: { width: 58, height: 58, borderRadius: 29, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },

  live: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.goldSoft, borderWidth: 1, borderColor: colors.goldLine },
  liveDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.gold },
  liveTitle: { color: colors.ink, fontFamily: font.semibold, fontSize: 15 },

  switch: { flexDirection: 'row', height: 46, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft },
  switchInd: { position: 'absolute', top: 4, bottom: 4, borderRadius: radius.pill },
  switchItem: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  switchText: { color: colors.mute, fontSize: 15, fontFamily: font.semibold },

  boardHead: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 4, marginTop: 4 },
  offer: { padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft, gap: 12 },
  offerTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  who: { color: colors.ink, fontFamily: font.semibold, fontSize: 15 },
  stats: { color: colors.mute, fontFamily: font.regular, fontSize: 12, marginTop: 1 },
  platform: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line },
  platformText: { color: colors.mute, fontFamily: font.mono, fontVariant: ['tabular-nums'], fontSize: 12 },
  offerMid: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  price: { color: colors.ink, fontFamily: font.monoBold, fontVariant: ['tabular-nums'], fontSize: 26, letterSpacing: -1 },
  per: { color: colors.mute, fontSize: 12, fontFamily: font.medium },
  cta: { height: 38, minWidth: 78, paddingHorizontal: 16, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  ctaText: { color: colors.onGold, fontFamily: font.bold, fontSize: 15 },
  offerFoot: { flexDirection: 'row', paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  footVal: { color: colors.ink, fontFamily: font.mono, fontVariant: ['tabular-nums'], fontSize: 13, marginTop: 3 },

  bank: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft },
  bankIcon: { width: 40, height: 40, borderRadius: 14, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' },
  list: { borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft, paddingHorizontal: 14 },
  tradeRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  roleTag: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  roleText: { fontFamily: font.bold, fontSize: 14 },
  mini: { paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line },
  miniText: { color: colors.ink, fontFamily: font.semibold, fontSize: 12 },
  ghost: { marginTop: 6, paddingHorizontal: 18, paddingVertical: 11, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.goldLine },
  ghostText: { color: colors.gold, fontFamily: font.semibold, fontSize: 14 },
  note: { ...type.footnote, textAlign: 'center', paddingVertical: 12 },
  err: { ...type.footnote, color: colors.down, textAlign: 'center' },
});
