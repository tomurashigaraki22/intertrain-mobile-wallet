import { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowRight01Icon, Delete02Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { BILL_ICONS } from '@/components/BillIcons';
import { colors, font, radius, type } from '@/theme';
import { tap } from '@/lib/haptics';
import {
  CATEGORIES, categoryOf, forgetRecipient, getBillsConfig, getPaidBills, getPending, getSaved, maskCustomer, ngn,
  type BillsConfig, type PaidBill, type Pending, type Saved,
} from '@/lib/bills';

const STATUS: Record<PaidBill['status'], { text: string; color: string }> = {
  pending: { text: 'Pending', color: colors.warning }, paid: { text: 'Paid', color: colors.up }, returned: { text: 'Returned', color: colors.mute },
  checking: { text: 'Checking', color: colors.warning }, not_paid: { text: 'Not paid', color: colors.mute },
};

/* Pay bills: the four kinds as tiles, payments still running, saved numbers and meters, and the bills paid from this phone. */
export default function Bills() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [cfg, setCfg] = useState<BillsConfig | null>(null);
  const [pending, setPendingList] = useState<Pending[]>([]);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [paid, setPaid] = useState<PaidBill[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    const [c, p, s, h] = await Promise.all([getBillsConfig(), getPending(), getSaved(), getPaidBills()]);
    setCfg(c); setPendingList(p); setSaved(s); setPaid(h);
  }, []);
  // coming back from a payment: it may have finished, or a number been saved
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const off = cfg !== null && !cfg.enabled;
  const open = (params: Record<string, string>) => { tap(); router.push({ pathname: '/bill', params }); };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingTop: insets.top + 18, paddingHorizontal: 16, paddingBottom: insets.bottom + 110, gap: 18 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.gold} />}>
      <View style={{ gap: 6, paddingHorizontal: 4 }}>
        <Text style={[type.eyebrow, { color: colors.gold }]}>Pay bills</Text>
        <Text style={type.title2}>Airtime, data, power and TV from your naira</Text>
        <Text style={type.sub}>
          {off ? 'Bill payments are not available right now. Your balance is safe; try again shortly.'
            : cfg?.enabled ? `You pay in K-ESP at ${ngn(cfg.rateNgnPerKesp)} each, held for ${cfg.ttlMinutes} minutes while you pay.` : ' '}
        </Text>
      </View>

      {pending.length > 0 && (
        <View style={styles.card}>
          {pending.map((p, i) => (
            <Pressable key={p.orderId} onPress={() => open({ orderId: p.orderId, category: p.category })} style={({ pressed }) => [styles.row, i < pending.length - 1 && styles.divider, pressed && { backgroundColor: colors.surface2 }]} accessibilityRole="button">
              <View style={styles.ico}><Icon icon={BILL_ICONS[p.category]} size={20} color={colors.gold} /></View>
              <View style={{ flex: 1 }}><Text style={type.headline}>{p.label}</Text><Text style={type.footnote}>{ngn(p.amountNgn)} · {maskCustomer(p.customer)} · in progress</Text></View>
              <Icon icon={ArrowRight01Icon} size={18} color={colors.mute} />
            </Pressable>
          ))}
        </View>
      )}

      <View style={styles.grid}>
        {CATEGORIES.map((c) => (
          <Pressable key={c.id} disabled={off} onPress={() => open({ category: c.id })} style={({ pressed }) => [styles.tile, off && { opacity: 0.5 }, pressed && { backgroundColor: colors.surface2 }]} accessibilityRole="button" accessibilityLabel={`Pay ${c.label}`}>
            <View style={styles.tileIco}><Icon icon={BILL_ICONS[c.id]} size={22} color={colors.gold} /></View>
            <Text style={[type.headline, { marginTop: 14 }]}>{c.label}</Text>
            <Text style={type.footnote}>{c.hint}</Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Saved</Text>
        {saved.length === 0 && <Text style={[type.footnote, { paddingBottom: 16 }]}>Numbers, meters and smartcards you save appear here for one-tap repeats.</Text>}
        {saved.map((s, i) => (
          <View key={s.id} style={[styles.row, i < saved.length - 1 && styles.divider]}>
            <View style={styles.ico}><Icon icon={BILL_ICONS[s.category]} size={20} color={colors.gold} /></View>
            <Pressable disabled={off} onPress={() => open({ category: s.category, saved: s.id })} style={{ flex: 1 }} accessibilityRole="button">
              <Text style={type.headline} numberOfLines={1}>{s.customerName || maskCustomer(s.customer)}</Text>
              <Text style={type.footnote} numberOfLines={1}>{categoryOf(s.category)?.label} · {s.billerShort} · {s.customer}</Text>
            </Pressable>
            <Pressable hitSlop={10} onPress={async () => { tap(); setSaved(await forgetRecipient(s.id)); }} accessibilityRole="button" accessibilityLabel={`Forget ${s.customer}`}>
              <Icon icon={Delete02Icon} size={18} color={colors.mute} />
            </Pressable>
          </View>
        ))}
      </View>

      {paid.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Recent bills</Text>
          {paid.slice(0, 20).map((b, i) => (
            <Pressable key={b.orderId} onPress={() => open({ orderId: b.orderId, category: b.category })} style={({ pressed }) => [styles.row, i < Math.min(paid.length, 20) - 1 && styles.divider, pressed && { backgroundColor: colors.surface2 }]} accessibilityRole="button">
              <View style={styles.ico}><Icon icon={BILL_ICONS[b.category]} size={20} color={colors.ink} /></View>
              <View style={{ flex: 1 }}><Text style={type.headline} numberOfLines={1}>{b.label}</Text><Text style={type.footnote}>{maskCustomer(b.customer)} · {new Date(b.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</Text></View>
              <View style={{ alignItems: 'flex-end' }}><Text style={styles.amt}>−{ngn(b.amountNgn)}</Text><Text style={[type.footnote, { color: STATUS[b.status].color }]}>{STATUS[b.status].text}</Text></View>
            </Pressable>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { width: '48%', flexGrow: 1, minHeight: 140, padding: 16, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft, gap: 2 },
  tileIco: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, paddingHorizontal: 16, borderWidth: 1, borderColor: colors.lineSoft },
  cardTitle: { fontSize: 18, fontFamily: font.medium, color: colors.ink, letterSpacing: -0.3, paddingTop: 16, paddingBottom: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  ico: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface3, alignItems: 'center', justifyContent: 'center' },
  amt: { color: colors.ink, fontSize: 15, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
});
