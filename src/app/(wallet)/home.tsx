import { useCallback, useEffect, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing, interpolate, interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming, type SharedValue,
} from 'react-native-reanimated';
import { ArrowDataTransferHorizontalIcon, ArrowDownLeft01Icon, ArrowRight01Icon, ArrowUpRight01Icon, Copy01Icon, CreditCardIcon, QrCode01Icon, TimeQuarterPassIcon, Tick02Icon } from '@hugeicons/core-free-icons';
import { Icon, type IconSvgElement } from '@/components/Icon';
import { TokenIcon } from '@/components/TokenIcon';
import { Kesp } from '@/components/Kesp';
import { FlapNumber, RailSpinner, useTilt } from '@/components/motion';
import { TxSheet, kindIcon } from '@/components/TxSheet';
import { colors, font, radius, type } from '@/theme';
import { tap } from '@/lib/haptics';
import { copy } from '@/lib/clipboard';
import { short } from '@/lib/wallet/core';
import { useSession } from '@/lib/wallet/session';
import type { Holding } from '@/vendor/sdk/index.js';
import { fetchActivity, label, when, type Activity } from '@/lib/history';
import { getBillsConfig } from '@/lib/bills';
import { BILL_ICONS } from '@/components/BillIcons';

const money = (v: number) => v.toLocaleString(undefined, { style: 'currency', currency: 'USD' });
const naira = (v: number) => `₦${v.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const CUR_KEY = 'home.currency.v1';
const amount = (v: string | number) => Number(v).toLocaleString(undefined, { maximumFractionDigits: 6 });

/* ---------- boarding-pass balance card ---------- */

/* With a naira rate known, the balance shows in naira by default (what it buys in bills); a tap on ₦ / $ switches. */
function BalanceCard({ usd, address, online, width, rate, cur, onCur }: { usd: number | null; address: string; online: boolean; width: number; rate: number; cur: 'ngn' | 'usd'; onCur: (c: 'ngn' | 'usd') => void }) {
  const inNgn = cur === 'ngn' && rate > 0;
  const shown = usd === null ? '' : inNgn ? naira(usd * rate) : money(usd);
  const tilt = useTilt();
  const [copied, setCopied] = useState(false);
  const card = useAnimatedStyle(() => ({
    transform: [{ perspective: 1000 }, { rotateY: `${tilt.x.value * 4}deg` }, { rotateX: `${-tilt.y.value * 3}deg` }],
  }));
  // a band of foil light that slides across the card the way light catches a printed pass as you tilt it
  const foil = useAnimatedStyle(() => ({ transform: [{ translateX: tilt.x.value * width * 0.45 - width * 0.1 }, { translateY: tilt.y.value * 40 }, { rotateZ: '-18deg' }] }));

  return (
    <Animated.View style={[styles.pass, card]}>
      <View style={styles.passTop}>
        <Animated.View pointerEvents="none" style={[styles.foil, { width: width * 0.7, left: width * 0.15 }, foil]}>
          <LinearGradient colors={['rgba(234,179,8,0)', 'rgba(234,179,8,0.11)', 'rgba(254,243,199,0.09)', 'rgba(234,179,8,0)']} start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        <View style={styles.passHead}>
          <Text style={type.eyebrow}>Total balance</Text>
          {rate > 0 && (
            <View style={styles.cur} accessibilityRole="radiogroup" accessibilityLabel="Show balance in">
              {(['ngn', 'usd'] as const).map((c) => (
                <Pressable key={c} onPress={() => { tap(); onCur(c); }} style={[styles.curBtn, (c === 'ngn') === inNgn && styles.curOn]} accessibilityRole="radio" accessibilityState={{ selected: (c === 'ngn') === inNgn }} accessibilityLabel={c === 'ngn' ? 'Naira' : 'Dollars'}>
                  <Text style={[styles.curText, (c === 'ngn') === inNgn && { color: colors.onGold }]}>{c === 'ngn' ? '₦' : '$'}</Text>
                </Pressable>
              ))}
            </View>
          )}
          <View style={styles.signal}><View style={[styles.lamp, { backgroundColor: online ? colors.up : colors.down }]} /><Text style={[type.eyebrow, { color: online ? colors.up : colors.down }]}>{online ? 'Live' : 'Offline'}</Text></View>
        </View>
        <View style={{ marginTop: 14, minHeight: 54 }}>
          {usd === null
            ? <View style={{ height: 54, justifyContent: 'center' }}><RailSpinner size={30} /></View>
            : <FlapNumber value={shown} height={54} style={type.balance} accessibilityLabel={`Balance ${shown}`} />}
        </View>
        <Pressable onPress={async () => { tap(); const r = await copy(address); if (r === 'copied') { setCopied(true); setTimeout(() => setCopied(false), 1400); } }}
          style={({ pressed }) => [styles.addr, pressed && { backgroundColor: colors.surface3 }]} accessibilityRole="button" accessibilityLabel="Copy address">
          <Text style={styles.addrText}>{short(address, 10, 6)}</Text>
          <Icon icon={copied ? Tick02Icon : Copy01Icon} size={14} color={copied ? colors.up : colors.mute} />
        </Pressable>
      </View>
      <View style={styles.perf}>
        <View style={[styles.notch, { left: -11 }]} />
        <View style={styles.dashes}>{Array.from({ length: 24 }, (_, i) => <View key={i} style={styles.dash} />)}</View>
        <View style={[styles.notch, { right: -11 }]} />
      </View>
      <View style={styles.passStub}>
        <View><Text style={type.eyebrow}>Network</Text><Text style={styles.stubVal}>Intertrain</Text></View>
        <View><Text style={type.eyebrow}>Asset</Text><View style={{ marginTop: 3 }}><Kesp size={14} weight="600" /></View></View>
        <View style={{ alignItems: 'flex-end' }}><Text style={type.eyebrow}>Rate</Text><Text style={styles.stubVal}>{inNgn ? `1 = ₦${rate.toLocaleString('en-NG', { maximumFractionDigits: 2 })}` : '1 = $1.00'}</Text></View>
      </View>
    </Animated.View>
  );
}

/* ---------- the action rail: four stations on a track, with a train that runs past them on arrival ---------- */

type Nudge = 'upRight' | 'downLeft' | 'right' | 'rewind';
function Station({ i, count, run, icon, label: text, nudge, onPress }: { i: number; count: number; run: SharedValue<number>; icon: IconSvgElement; label: string; nudge: Nudge; onPress: () => void }) {
  const push = useSharedValue(0);
  const centre = (i + 0.5) / count;
  const lit = useAnimatedStyle(() => {
    const k = interpolate(run.value, [centre - 0.12, centre, centre + 0.2], [0, 1, 0], 'clamp');
    return { borderColor: interpolateColor(k, [0, 1], [colors.line, colors.gold]), transform: [{ translateY: -k * 3 }, { scale: 1 - push.value * 0.08 }] };
  });
  const glyph = useAnimatedStyle(() => {
    const p = push.value;
    if (nudge === 'rewind') return { transform: [{ rotateZ: `${-p * 70}deg` }] };
    const [dx, dy] = nudge === 'upRight' ? [3, -3] : nudge === 'downLeft' ? [-3, 3] : [4, 0];
    return { transform: [{ translateX: dx * p }, { translateY: dy * p }] };
  });
  return (
    <Pressable onPress={() => { tap(); onPress(); }} onPressIn={() => { push.value = withTiming(1, { duration: 110 }); }} onPressOut={() => { push.value = withSpring(0, { damping: 10, stiffness: 260 }); }}
      style={styles.station} accessibilityRole="button" accessibilityLabel={text}>
      <Animated.View style={[styles.stationNode, i === 0 && styles.stationPrimary, lit]}><Animated.View style={glyph}><Icon icon={icon} size={22} color={i === 0 ? colors.onGold : colors.ink} /></Animated.View></Animated.View>
      <Text style={styles.stationLabel}>{text}</Text>
    </Pressable>
  );
}

function ActionRail({ actions }: { actions: Array<{ icon: IconSvgElement; label: string; nudge: Nudge; go: () => void }> }) {
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const run = useSharedValue(reduced ? 2 : -0.2);
  useEffect(() => {
    if (!w || reduced) return;
    run.value = withDelay(350, withTiming(1.3, { duration: 1500, easing: Easing.bezier(0.35, 0.05, 0.3, 1) }));
  }, [w, reduced, run]);
  const train = useAnimatedStyle(() => ({ opacity: run.value > 1.25 ? 0 : 1, transform: [{ translateX: run.value * w - 28 }] }));
  return (
    <View style={styles.rail} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={styles.track} />
      <View style={styles.trackClip}><Animated.View style={[styles.train, train]} /></View>
      {actions.map((a, i) => <Station key={a.label} i={i} count={actions.length} run={run} icon={a.icon} label={a.label} nudge={a.nudge} onPress={a.go} />)}
    </View>
  );
}

/* ---------- segmented control with an inchworm indicator ---------- */

function Segments({ value, onChange }: { value: 'crypto' | 'activity'; onChange: (v: 'crypto' | 'activity') => void }) {
  const [w, setW] = useState(0);
  const idx = value === 'crypto' ? 0 : 1;
  const L = useSharedValue(0), R = useSharedValue(0.5);
  useEffect(() => {
    const l = idx * 0.5, r = l + 0.5;
    const lead = { duration: 240, easing: Easing.bezier(0.5, 0, 0.2, 1) }, trail = { duration: 400, easing: Easing.bezier(0.6, 0, 0.1, 1) };
    if (l > L.value) { R.value = withTiming(r, lead); L.value = withDelay(80, withTiming(l, trail)); } else { L.value = withTiming(l, lead); R.value = withDelay(80, withTiming(r, trail)); }
  }, [idx, L, R]);
  const ind = useAnimatedStyle(() => ({ left: L.value * w + 4, width: (R.value - L.value) * w - 8 }));
  return (
    <View style={styles.seg} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <Animated.View style={[styles.segInd, ind]} />
      {(['crypto', 'activity'] as const).map((t) => (
        <Pressable key={t} onPress={() => { tap(); onChange(t); }} style={styles.segItem} accessibilityRole="tab" accessibilityState={{ selected: value === t }}>
          <Text style={[styles.segText, value === t && { color: colors.ink }]}>{t === 'crypto' ? 'Assets' : 'Activity'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/* ---------- activity as a route map: the line is laid down the page and each stop clicks into place as it arrives ---------- */

function Stop({ i, icon, inbound, pending, last, children, onPress }: { i: number; icon: IconSvgElement; inbound: boolean; pending?: boolean; last: boolean; children: ReactNode; onPress?: () => void }) {
  const reduced = useReducedMotion();
  const animate = !reduced && i < 14;
  const lay = useSharedValue(animate ? 0 : 1);
  const node = useSharedValue(animate ? 0 : 1);
  useEffect(() => {
    if (!animate) return;
    lay.value = withDelay(i * 70, withTiming(1, { duration: 260, easing: Easing.linear }));
    node.value = withDelay(i * 70 + 60, withSequence(withTiming(1.12, { duration: 200, easing: Easing.out(Easing.quad) }), withSpring(1, { damping: 12, stiffness: 220 })));
  }, [animate, i, lay, node]);
  const line = useAnimatedStyle(() => ({ transform: [{ scaleY: lay.value }] }));
  // the stop arrives as a rotated square and turns into a round station marker as it settles
  const marker = useAnimatedStyle(() => ({
    opacity: Math.min(1, node.value * 1.4),
    borderRadius: interpolate(node.value, [0, 1], [6, 21], 'clamp'),
    transform: [{ rotateZ: `${(1 - Math.min(node.value, 1)) * 45}deg` }, { scale: 0.5 + node.value * 0.5 }],
  }));
  const body = useAnimatedStyle(() => ({ opacity: node.value > 0 ? 1 : 0, transform: [{ translateX: (1 - Math.min(node.value, 1)) * 14 }] }));
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.stop, pressed && { backgroundColor: colors.surface }]} accessibilityRole={onPress ? 'button' : undefined} accessibilityHint={onPress ? 'Shows transaction details' : undefined}>
      <View style={styles.stopRail}>
        {!last && <Animated.View style={[styles.stopLine, { transformOrigin: 'top' }, line]} />}
        <Animated.View style={[styles.stopNode, inbound && { backgroundColor: colors.upSoft, borderColor: 'rgba(16,185,129,0.35)' }, pending && { borderStyle: 'dashed', borderColor: colors.goldLine }, marker]}>
          <Icon icon={icon} size={19} color={inbound ? colors.up : colors.ink} />
        </Animated.View>
      </View>
      <Animated.View style={[styles.stopBody, body]}>{children}</Animated.View>
    </Pressable>
  );
}

/* Home: a boarding pass for the balance, the four actions as stations on a line, then assets or the route of past activity. */
export default function Home() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { wallet, name, recent } = useSession();
  const [balance, setBalance] = useState<string | null>(null);
  const [tokens, setTokens] = useState<Holding[]>([]);
  const [online, setOnline] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<'crypto' | 'activity'>('crypto');
  const [history, setHistory] = useState<Activity[] | null>(null);
  const [historyDone, setHistoryDone] = useState(false);
  const [historyErr, setHistoryErr] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selected, setSelected] = useState<Activity | null>(null);
  const [rate, setRate] = useState(0);
  const [cur, setCur] = useState<'ngn' | 'usd'>('ngn');
  const pickCur = (c: 'ngn' | 'usd') => { setCur(c); AsyncStorage.setItem(CUR_KEY, c).catch(() => {}); };
  // the naira rate and the remembered currency, refreshed every minute like the balance
  const loadRate = useCallback(async () => {
    const [c, saved] = await Promise.all([getBillsConfig(), AsyncStorage.getItem(CUR_KEY).catch(() => null)]);
    setRate(c.enabled ? Number(c.rateNgnPerKesp) : 0);
    if (saved === 'ngn' || saved === 'usd') setCur(saved);
  }, []);
  useEffect(() => { loadRate(); const t = setInterval(loadRate, 60_000); return () => clearInterval(t); }, [loadRate]);

  const loadHistory = useCallback(async (fresh = false) => {
    if (!wallet) return;
    try {
      const before = fresh ? undefined : history?.[history.length - 1]?.height;
      if (!fresh) setLoadingMore(true);
      const r = await fetchActivity(wallet.address, before);
      setHistory((h) => (fresh || !h ? r.items : [...h, ...r.items]));
      setHistoryDone(r.items.length < 40 && r.complete);
      setHistoryErr(false);
    } catch { setHistoryErr(true); }
    setLoadingMore(false);
  }, [wallet, history]);

  const load = useCallback(async () => {
    if (!wallet) return;
    try {
      const [b, h] = await Promise.all([wallet.balance(), wallet.holdings()]);
      setBalance(b); setTokens(h.filter((x) => x.symbol !== 'WSK' && !x.key.startsWith('pool:'))); setOnline(true);
    } catch { setOnline(false); }
  }, [wallet]);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  useEffect(() => { if (tab === 'activity' && history === null) loadHistory(true); }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps
  const refresh = async () => { setRefreshing(true); await Promise.all([load(), tab === 'activity' ? loadHistory(true) : null]); setRefreshing(false); };

  if (!wallet) return <View style={styles.screen} />;
  const usd = balance === null ? null : Number(balance); // 1 K-ESP = 1 USD

  const actions = [
    { icon: ArrowUpRight01Icon, label: 'Send', nudge: 'upRight' as const, go: () => router.push('/send') },
    { icon: ArrowDownLeft01Icon, label: 'Receive', nudge: 'downLeft' as const, go: () => router.push('/receive') },
    { icon: CreditCardIcon, label: 'Buy', nudge: 'right' as const, go: () => router.push('/buy') },
    { icon: TimeQuarterPassIcon, label: 'History', nudge: 'rewind' as const, go: () => { setTab('activity'); loadHistory(true); } },
  ];
  const pending = recent.filter((r) => r.at / 1000 > (history?.[0]?.timestamp ?? 0));
  const stops = pending.length + (history?.length ?? 0);

  return (
    <View style={styles.screen}>
      <View style={[styles.top, { paddingTop: insets.top + 6 }]}>
        <View style={styles.walletPill}>
          <View style={styles.monogram}><Text style={styles.monogramText}>{name.slice(0, 1).toUpperCase()}</Text></View>
          <Text style={styles.walletName}>{name}</Text>
        </View>
        <Pressable onPress={() => router.push('/scan')} hitSlop={10} style={({ pressed }) => [styles.iconBtn, pressed && { backgroundColor: colors.surface3 }]} accessibilityLabel="Scan a QR code to send">
          <Icon icon={QrCode01Icon} size={21} />
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 110 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.gold} />}>
        <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>
          <BalanceCard usd={usd} address={wallet.address} online={online} width={width - 32} rate={rate} cur={cur} onCur={pickCur} />
        </View>

        <ActionRail actions={actions} />

        {rate > 0 && (
          <Pressable onPress={() => { tap(); router.push('/bills'); }} style={({ pressed }) => [styles.p2p, pressed && { backgroundColor: colors.surface2 }]} accessibilityRole="button" accessibilityLabel="Pay bills">
            <View style={styles.p2pIcon}><Icon icon={BILL_ICONS.bills} size={20} color={colors.gold} /></View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Pay bills with your naira</Text>
              <Text style={styles.rowSub}>Airtime, data, electricity and cable TV in a few taps.</Text>
            </View>
            <Icon icon={ArrowRight01Icon} size={18} color={colors.mute} />
          </Pressable>
        )}

        <Pressable onPress={() => { tap(); router.push('/p2p'); }} style={({ pressed }) => [styles.p2p, pressed && { backgroundColor: colors.surface2 }]} accessibilityRole="button" accessibilityLabel="Open the P2P market">
          <View style={styles.p2pIcon}><Icon icon={ArrowDataTransferHorizontalIcon} size={20} color={colors.gold} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowTitle}>Trade Espees with people</Text>
            <Text style={styles.rowSub}>Buy or sell Espees for naira at your price. Escrow-protected.</Text>
          </View>
          <Icon icon={ArrowRight01Icon} size={18} color={colors.mute} />
        </Pressable>

        <View style={{ paddingHorizontal: 16 }}><Segments value={tab} onChange={setTab} /></View>

        {tab === 'crypto' ? (
          <View style={{ paddingHorizontal: 16, gap: 8, marginTop: 14 }}>
            <View style={styles.asset}>
              <TokenIcon symbol="WSK" />
              <View style={{ flex: 1 }}>
                <Kesp size={17} weight="600" />
                <Text style={styles.rowSub}>$1.00 · Intertrain</Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.rowAmt}>{balance === null ? '—' : amount(balance)}</Text>
                <Text style={styles.rowSub}>{usd === null ? ' ' : money(usd)}</Text>
              </View>
            </View>
            {tokens.map((h) => (
              <View key={h.key} style={styles.asset}>
                <TokenIcon symbol={h.symbol} />
                <View style={{ flex: 1 }}><Text style={styles.rowTitle}>{h.symbol}</Text><Text style={styles.rowSub}>Intertrain token</Text></View>
                <Text style={styles.rowAmt}>{amount(h.amount)}</Text>
              </View>
            ))}
            {!online && <Text style={styles.note}>Can't reach Intertrain right now. Pull down to try again.</Text>}
          </View>
        ) : (
          <View style={{ marginTop: 12 }}>
            {/* sends made in this session that the indexer may not have picked up yet */}
            {pending.map((s, i) => (
              <Stop key={s.hash} i={i} icon={ArrowUpRight01Icon} inbound={false} pending last={i === stops - 1}>
                <View style={{ flex: 1 }}><Text style={styles.rowTitle}>Sent</Text><Text style={styles.rowSub}>To {short(s.to, 8, 4)} · Pending</Text></View>
                <Text style={styles.rowAmt}>−{amount(s.amount)}</Text>
              </Stop>
            ))}
            {history === null && !historyErr && <View style={styles.loading}><RailSpinner size={34} /><Text style={type.footnote}>Loading the route…</Text></View>}
            {historyErr && <Text style={styles.note}>Couldn't load history. Pull down to try again.</Text>}
            {history?.length === 0 && pending.length === 0 && <Text style={styles.note}>No activity yet. When you send, receive or buy, it shows up here.</Text>}
            {history?.map((h, j) => {
              const i = pending.length + j;
              const inbound = h.direction === 'in';
              const who = h.kind === 'deposit' ? 'Added to your wallet' : h.kind === 'withdraw' ? `To ${short(h.counterparty ?? '', 6, 4)}` : `${inbound ? 'From' : 'To'} ${short(h.counterparty ?? '', 8, 4)}`;
              return (
                <Stop key={`${h.height}-${h.kind}-${h.index}-${h.direction}`} i={i} icon={kindIcon(h)} inbound={inbound} last={i === stops - 1} onPress={() => { tap(); setSelected(h); }}>
                  <View style={{ flex: 1 }}><Text style={styles.rowTitle}>{label(h)}</Text><Text style={styles.rowSub} numberOfLines={1}>{who} · {when(h.timestamp)}</Text></View>
                  <Text style={[styles.rowAmt, inbound && { color: colors.up }]}>{inbound ? '+' : '−'}{amount(Number(h.amount) / 1e6)}</Text>
                </Stop>
              );
            })}
            {!!history?.length && !historyDone && (
              <Pressable onPress={() => loadHistory(false)} style={styles.more} disabled={loadingMore}>
                {loadingMore ? <RailSpinner size={24} /> : <Text style={styles.moreText}>Load earlier stops</Text>}
              </Pressable>
            )}
          </View>
        )}
      </ScrollView>
      <TxSheet tx={selected} me={wallet.address} onClose={() => setSelected(null)} />
    </View>
  );
}

const styles = StyleSheet.create({
  cur: { flexDirection: 'row', padding: 2, borderRadius: radius.pill, backgroundColor: colors.surface3, marginLeft: 'auto', marginRight: 10 },
  curBtn: { minWidth: 32, height: 24, paddingHorizontal: 8, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  curOn: { backgroundColor: colors.gold },
  curText: { color: colors.mute, fontSize: 13, fontFamily: font.medium },
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 4 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.fieldBorder },
  walletPill: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, paddingLeft: 4, paddingRight: 14, height: 42, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.lineSoft },
  monogram: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  monogramText: { color: colors.onGold, fontFamily: font.bold, fontSize: 15 },
  walletName: { color: colors.ink, fontSize: 15, fontFamily: font.semibold },

  pass: { borderRadius: radius.xl, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  passTop: { padding: 20, paddingBottom: 18, overflow: 'hidden', borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl },
  foil: { position: 'absolute', top: -80, bottom: -80 },
  passHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  signal: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  lamp: { width: 6, height: 6, borderRadius: 3 },
  addr: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', gap: 8, paddingVertical: 7, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.surface2, marginTop: 12 },
  addrText: { color: colors.mute, fontSize: 12.5, fontFamily: font.code },
  perf: { height: 20, justifyContent: 'center' },
  notch: { position: 'absolute', width: 22, height: 22, borderRadius: 11, backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.line },
  dashes: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20 },
  dash: { width: 5, height: 1.5, borderRadius: 1, backgroundColor: colors.line },
  passStub: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 4, paddingBottom: 18 },
  stubVal: { color: colors.ink, fontFamily: font.mono, fontVariant: ['tabular-nums'], fontSize: 13, marginTop: 4 },

  rail: { flexDirection: 'row', marginHorizontal: 20, marginTop: 26, marginBottom: 26 },
  track: { position: 'absolute', left: 0, right: 0, top: 26, height: 1, backgroundColor: colors.line, borderRadius: 1 },
  trackClip: { position: 'absolute', left: 0, right: 0, top: 25, height: 4, overflow: 'hidden' },
  train: { width: 56, height: 4, borderRadius: 2, backgroundColor: colors.gold },
  station: { flex: 1, alignItems: 'center', gap: 9 },
  stationNode: { width: 54, height: 54, borderRadius: 27, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
  /** the first action is the primary one: solid gold, as in the system's quick actions */
  stationPrimary: { backgroundColor: colors.gold },
  stationLabel: { color: colors.ink2, fontSize: 13, fontFamily: font.regular },

  p2p: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginTop: -8, marginBottom: 18, padding: 16, borderRadius: radius.lg, backgroundColor: colors.goldSoft },
  p2pIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', height: 46, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft },
  segInd: { position: 'absolute', top: 4, bottom: 4, borderRadius: radius.pill, backgroundColor: colors.surface3 },
  segItem: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  segText: { color: colors.mute, fontSize: 15, fontFamily: font.regular },

  asset: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft },
  rowTitle: { color: colors.ink, fontSize: 16, fontFamily: font.semibold },
  rowSub: { color: colors.mute, fontSize: 13, fontFamily: font.regular, marginTop: 2 },
  rowAmt: { color: colors.ink, fontSize: 15, fontFamily: font.mono, fontVariant: ['tabular-nums'] },

  stop: { flexDirection: 'row', paddingHorizontal: 20 },
  stopRail: { width: 42, alignItems: 'center' },
  stopLine: { position: 'absolute', top: 30, bottom: -30, width: 2, backgroundColor: colors.line },
  stopNode: { marginTop: 9, width: 42, height: 42, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  stopBody: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 18, marginLeft: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },

  note: { ...type.footnote, textAlign: 'center', paddingHorizontal: 30, paddingVertical: 20 },
  loading: { alignItems: 'center', gap: 12, paddingVertical: 30 },
  more: { alignItems: 'center', justifyContent: 'center', paddingVertical: 18, minHeight: 60 },
  moreText: { color: colors.gold, fontSize: 15, fontFamily: font.semibold },
});
