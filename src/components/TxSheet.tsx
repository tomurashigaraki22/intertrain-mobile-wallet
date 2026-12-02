import { useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowDownLeft01Icon, ArrowUpRight01Icon, Cancel01Icon, Copy01Icon, CreditCardIcon, LinkSquare02Icon, Money03Icon, Tick02Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { Kesp } from '@/components/Kesp';
import { FlapNumber } from '@/components/motion';
import { colors, font, radius, type } from '@/theme';
import { tap } from '@/lib/haptics';
import { copy } from '@/lib/clipboard';
import { label, type Activity } from '@/lib/history';
import { EXPLORER, short } from '@/lib/wallet/core';

const fmt = (micro: string | null | undefined) => (Number(micro ?? 0) / 1e6).toLocaleString(undefined, { maximumFractionDigits: 6 });
const fullDate = (ts: number) => new Date(ts > 1e12 ? ts : ts * 1000).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

export const kindIcon = (h: Pick<Activity, 'kind' | 'direction'>) =>
  h.kind === 'deposit' ? CreditCardIcon : h.kind === 'withdraw' ? Money03Icon : h.direction === 'in' ? ArrowDownLeft01Icon : ArrowUpRight01Icon;

/* Bottom sheet with everything about one transaction. The amount rolls in on the departure-board drums. */
export function TxSheet({ tx, me, onClose }: { tx: Activity | null; me: string; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const [copied, setCopied] = useState<string | null>(null);
  if (!tx) return null;
  const inbound = tx.direction === 'in';
  const ref = tx.reference ? (tx.reference.startsWith('0x') ? tx.reference : `0x${tx.reference}`) : null;
  const tint = inbound ? colors.up : colors.ink;

  const doCopy = async (k: string, v: string) => { tap(); const r = await copy(v); if (r === 'copied') { setCopied(k); setTimeout(() => setCopied(null), 1300); } };

  const rows: Array<{ k: string; v: string; copyValue?: string; link?: string }> = [
    { k: 'Date', v: fullDate(tx.timestamp) },
    { k: 'Status', v: 'Completed' },
  ];
  if (tx.kind === 'transfer') {
    rows.push({ k: inbound ? 'From' : 'To', v: short(tx.counterparty ?? '', 10, 6), copyValue: tx.counterparty ?? undefined });
    rows.push({ k: inbound ? 'To' : 'From', v: `${short(me, 10, 6)} (you)` });
  } else if (tx.kind === 'deposit') {
    rows.push({ k: 'Method', v: 'Bank transfer / Arbitrum USDC' });
    if (ref) rows.push({ k: 'Arbitrum tx', v: short(ref, 10, 6), copyValue: ref, link: `https://arbiscan.io/tx/${ref}` });
  } else if (tx.kind === 'withdraw') {
    rows.push({ k: 'Paid out to', v: short(tx.counterparty ?? '', 10, 6), copyValue: tx.counterparty ?? undefined, link: tx.counterparty ? `https://arbiscan.io/address/${tx.counterparty}` : undefined });
    rows.push({ k: 'Received as', v: 'USDC on Arbitrum' });
  }
  if (tx.fee && tx.fee !== '0') rows.push({ k: 'Network fee', v: `${fmt(tx.fee)} K-ESP` });
  if (tx.memo && tx.kind === 'transfer') rows.push({ k: 'Memo', v: tx.memo });
  rows.push({ k: 'Network', v: 'Intertrain' });
  rows.push({ k: 'Block', v: `#${tx.height.toLocaleString()}`, link: `${EXPLORER}/block/${tx.height}` });

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close details" />
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]} accessibilityViewIsModal>
        <View style={styles.grab} />
        <View style={styles.headRow}>
          <View style={{ width: 36 }} />
          <Text style={type.headline}>{label(tx)}</Text>
          <Pressable onPress={onClose} hitSlop={10} style={styles.x} accessibilityRole="button" accessibilityLabel="Close"><Icon icon={Cancel01Icon} size={18} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 8 }}>
          <View style={styles.hero}>
            <View style={[styles.icon, inbound && { backgroundColor: colors.upSoft, borderColor: 'rgba(16,185,129,0.3)' }]}><Icon icon={kindIcon(tx)} size={26} color={tint} /></View>
            <View style={styles.amtRow}>
              <Text style={[styles.amt, { color: tint }]}>{inbound ? '+' : '−'}</Text>
              <FlapNumber value={fmt(tx.amount)} height={42} style={[styles.amt, { color: tint }]} accessibilityLabel={`${inbound ? 'plus' : 'minus'} ${fmt(tx.amount)}`} />
              <View style={{ marginLeft: 6, marginTop: 4 }}><Kesp size={22} color={tint} /></View>
            </View>
            <Text style={type.sub}>≈ {(Number(tx.amount) / 1e6).toLocaleString(undefined, { style: 'currency', currency: 'USD' })}</Text>
            <View style={styles.chip}><Icon icon={Tick02Icon} size={14} color={colors.up} strokeWidth={2.2} /><Text style={styles.chipText}>Completed</Text></View>
          </View>
          <View style={styles.card}>
            {rows.map((r, i) => (
              <Pressable key={r.k} disabled={!r.copyValue && !r.link} onPress={() => (r.link ? (tap(), Linking.openURL(r.link)) : r.copyValue && doCopy(r.k, r.copyValue))}
                onLongPress={r.copyValue ? () => doCopy(r.k, r.copyValue!) : undefined}
                style={[styles.row, i < rows.length - 1 && styles.divider]} accessibilityRole={r.link || r.copyValue ? 'button' : undefined}>
                <Text style={type.eyebrow}>{r.k}</Text>
                <View style={styles.rowRight}>
                  <Text style={styles.val} numberOfLines={2}>{r.v}</Text>
                  {r.link ? <Icon icon={LinkSquare02Icon} size={15} color={colors.gold} /> : r.copyValue ? <Icon icon={copied === r.k ? Tick02Icon : Copy01Icon} size={15} color={copied === r.k ? colors.up : colors.mute} /> : null}
                </View>
              </Pressable>
            ))}
          </View>
        </ScrollView>
        <Pressable onPress={() => { tap(); Linking.openURL(`${EXPLORER}/block/${tx.height}`); }} style={styles.explorer} accessibilityRole="button">
          <Icon icon={LinkSquare02Icon} size={18} /><Text style={styles.explorerText}>View on block explorer</Text>
        </Pressable>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.overlay },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: '88%', backgroundColor: colors.elevated, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg },
  grab: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.surface3, marginTop: 10 },
  headRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 10 },
  x: { width: 36, height: 36, borderRadius: 18, borderWidth: 1, borderColor: colors.fieldBorder, alignItems: 'center', justifyContent: 'center' },
  hero: { alignItems: 'center', paddingVertical: 14, gap: 8 },
  icon: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center', marginBottom: 4, borderWidth: 1, borderColor: colors.lineSoft },
  amtRow: { flexDirection: 'row', alignItems: 'flex-start' },
  amt: { color: colors.ink, fontSize: 34, fontFamily: font.monoBold, fontVariant: ['tabular-nums'], letterSpacing: -1.5 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: colors.upSoft, marginTop: 2 },
  chipText: { color: colors.up, fontSize: 13, fontFamily: font.medium },
  card: { backgroundColor: colors.bg, borderRadius: radius.lg, paddingHorizontal: 16, marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 15, gap: 16 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 },
  val: { color: colors.ink, fontSize: 14, fontFamily: font.mono, fontVariant: ['tabular-nums'], textAlign: 'right', flexShrink: 1 },
  explorer: { flexDirection: 'row', gap: 8, marginHorizontal: 20, marginTop: 10, height: 54, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.fieldBorder, alignItems: 'center', justifyContent: 'center' },
  explorerText: { color: colors.ink, fontSize: 16, fontFamily: font.semibold },
});
