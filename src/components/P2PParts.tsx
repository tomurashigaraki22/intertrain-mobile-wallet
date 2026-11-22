import { useEffect, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { Copy01Icon, Shield01Icon, Tick02Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { colors, font, radius, type } from '@/theme';
import { tap } from '@/lib/haptics';
import { copy } from '@/lib/clipboard';
import { NAMES_API, client, short } from '@/lib/wallet/core';

/* ---------- people ---------- */

const nameCache = new Map<string, string | null>();
/** "@name" for addresses that claimed one, else a short address. Looked up once per address per app run. */
export function useNames(addresses: string[]) {
  const [, bump] = useState(0);
  const key = [...new Set(addresses.filter(Boolean))].sort().join(',');
  useEffect(() => {
    let live = true;
    for (const a of key ? key.split(',') : []) {
      if (nameCache.has(a)) continue;
      nameCache.set(a, null);
      fetch(`${NAMES_API}/by-address/${encodeURIComponent(a)}`).then((r) => (r.ok ? r.json() : null)).then((b) => { if (b?.name) { nameCache.set(a, b.name); if (live) bump((x) => x + 1); } }).catch(() => {});
    }
    return () => { live = false; };
  }, [key]);
  return (a: string) => (nameCache.get(a) ? `@${nameCache.get(a)}` : short(a, 7, 4));
}

export function Avatar({ label, size = 36 }: { label: string; size?: number }) {
  const ch = (label.startsWith('@') ? label[1] : label.replace(/^(wsk1|mna1)/, '')[0] || '?').toUpperCase();
  return <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}><Text style={[styles.avatarText, { fontSize: size * 0.42 }]}>{ch}</Text></View>;
}

/* ---------- time ---------- */

/** "12:04" until `until`, ticking every second; null without a deadline. */
export function useCountdown(until?: string | null) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!until) return; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [until]);
  if (!until) return null;
  const ms = Math.max(0, new Date(until).getTime() - now);
  return { text: `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, '0')}`, urgent: ms < 3 * 60_000 };
}

/** The network fee, read once from the chain. */
export function useFee() {
  const [fee, setFee] = useState<bigint>(1n);
  useEffect(() => { client.chainInfo().then((c) => c.fee_minimum && setFee(BigInt(c.fee_minimum))).catch(() => {}); }, []);
  return fee;
}

/* ---------- the trade as a three-stop route ---------- */

const STOPS = ['Escrow', 'Payment', 'Release'];
/** at: 0..2 is the stop in progress, 3 means arrived, -1 means the trade left the line (cancelled). */
export function Route({ at }: { at: number }) {
  const reduced = useReducedMotion();
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (reduced || at < 0 || at > 2) return;
    pulse.value = withRepeat(withSequence(withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 0 })), -1);
  }, [at, reduced, pulse]);
  const ring = useAnimatedStyle(() => ({ opacity: 1 - pulse.value, transform: [{ scale: 1 + pulse.value * 0.9 }] }));
  return (
    <View style={styles.route} accessibilityLabel={at >= 3 ? 'Trade complete' : at >= 0 ? `Step ${at + 1} of 3: ${STOPS[at]}` : 'Trade ended'}>
      {STOPS.map((s, i) => {
        const done = at > i, now = at === i;
        return (
          <View key={s} style={styles.stopCol}>
            {i < 2 && <View style={[styles.seg, (at > i) && { backgroundColor: colors.gold }]} />}
            <View style={styles.nodeWrap}>
              {now && <Animated.View style={[styles.ring, ring]} />}
              <View style={[styles.node, done && styles.nodeDone, now && styles.nodeNow]}>
                {done ? <Icon icon={Tick02Icon} size={14} color={colors.onGold} strokeWidth={2.4} /> : <Text style={[styles.nodeNum, now && { color: colors.gold }]}>{i + 1}</Text>}
              </View>
            </View>
            <Text style={[styles.stopLabel, (done || now) && { color: now ? colors.gold : colors.ink }]}>{s}</Text>
          </View>
        );
      })}
    </View>
  );
}

/* ---------- inputs and bits ---------- */

export function MoneyField({ prefix, suffix, big, ...p }: TextInputProps & { prefix?: string; suffix?: ReactNode; big?: boolean }) {
  const [focus, setFocus] = useState(false);
  return (
    <View style={[styles.field, focus && { borderColor: colors.goldLine }]}>
      {!!prefix && <Text style={[styles.prefix, big && { fontSize: 26 }]}>{prefix}</Text>}
      <TextInput {...p} placeholderTextColor={colors.faint} keyboardType={p.keyboardType ?? 'decimal-pad'} onFocus={(e) => { setFocus(true); p.onFocus?.(e); }} onBlur={(e) => { setFocus(false); p.onBlur?.(e); }}
        style={[styles.input, big && { fontSize: 32, paddingVertical: 14 }, p.style]} />
      {suffix}
    </View>
  );
}

export function Label({ children }: { children: ReactNode }) { return <Text style={[type.eyebrow, { marginBottom: 8 }]}>{children}</Text>; }

export function Chip({ label, on, onPress, tone = 'gold' }: { label: string; on?: boolean; onPress: () => void; tone?: 'gold' | 'up' | 'down' }) {
  const c = tone === 'up' ? colors.up : tone === 'down' ? colors.down : colors.gold;
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityState={{ selected: !!on }}
      style={[styles.chip, on && { backgroundColor: tone === 'gold' ? colors.goldSoft : tone === 'up' ? colors.upSoft : colors.downSoft, borderColor: c }]}>
      <Text style={[styles.chipText, on && { color: c }]}>{label}</Text>
    </Pressable>
  );
}

export function CopyRow({ k, v, big, last, extra }: { k: string; v: string; big?: boolean; last?: boolean; extra?: ReactNode }) {
  const [ok, setOk] = useState(false);
  return (
    <Pressable onPress={async () => { tap(); if ((await copy(v)) === 'copied') { setOk(true); setTimeout(() => setOk(false), 1400); } }} style={[styles.copyRow, !last && styles.divider]} accessibilityRole="button" accessibilityLabel={`Copy ${k}`}>
      <View style={{ flex: 1 }}>
        <Text style={type.eyebrow}>{k}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}><Text style={[styles.copyVal, big && styles.copyBig]}>{v}</Text>{extra}</View>
      </View>
      <View style={styles.copyBtn}><Icon icon={ok ? Tick02Icon : Copy01Icon} size={18} color={ok ? colors.up : colors.gold} /></View>
    </Pressable>
  );
}

export function SafeNote({ children }: { children: ReactNode }) {
  return <View style={styles.safe}><Icon icon={Shield01Icon} size={18} color={colors.gold} /><Text style={[type.footnote, { flex: 1 }]}>{children}</Text></View>;
}

export function Notice({ children, tone = 'gold' }: { children: ReactNode; tone?: 'gold' | 'up' | 'down' }) {
  const bg = tone === 'up' ? colors.upSoft : tone === 'down' ? colors.downSoft : colors.goldSoft;
  const line = tone === 'up' ? 'rgba(76,208,125,0.35)' : tone === 'down' ? 'rgba(255,90,78,0.3)' : colors.goldLine;
  return <View style={[styles.notice, { backgroundColor: bg, borderColor: line }]}><Text style={[type.callout, { fontSize: 15 }]}>{children}</Text></View>;
}

/** A tick box that has to be ticked before an irreversible step. */
export function Confirm({ on, onToggle, children }: { on: boolean; onToggle: () => void; children: ReactNode }) {
  return (
    <Pressable onPress={() => { tap(); onToggle(); }} style={styles.confirm} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
      <View style={[styles.box, on && { backgroundColor: colors.gold, borderColor: colors.gold }]}>{on && <Icon icon={Tick02Icon} size={14} color={colors.onGold} strokeWidth={2.6} />}</View>
      <Text style={[type.sub, { flex: 1, color: colors.ink }]}>{children}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  avatar: { backgroundColor: colors.surface3, borderWidth: 1, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.gold, fontFamily: font.bold },

  route: { flexDirection: 'row', paddingVertical: 6 },
  stopCol: { flex: 1, alignItems: 'center', gap: 8 },
  seg: { position: 'absolute', top: 15, left: '50%', right: '-50%', height: 2, backgroundColor: colors.line },
  nodeWrap: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: colors.gold },
  node: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.surface2, borderWidth: 1.5, borderColor: colors.line, alignItems: 'center', justifyContent: 'center' },
  nodeDone: { backgroundColor: colors.gold, borderColor: colors.gold },
  nodeNow: { borderColor: colors.gold, backgroundColor: colors.bg },
  nodeNum: { color: colors.mute, fontFamily: font.mono, fontSize: 13 },
  stopLabel: { color: colors.mute, fontFamily: font.medium, fontSize: 13 },

  field: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 16, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  prefix: { color: colors.gold, fontFamily: font.semibold, fontSize: 18 },
  // the field border already turns gold on focus; the browser's own focus ring is hidden on the web preview
  input: { flex: 1, minWidth: 0, width: 0, color: colors.ink, fontFamily: font.mono, fontSize: 18, paddingVertical: 15, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as object) : {}) },
  chip: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  chipText: { color: colors.ink, fontFamily: font.mono, fontSize: 13 },

  copyRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 13, gap: 12 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  copyVal: { color: colors.ink, fontFamily: font.mono, fontSize: 16 },
  copyBig: { fontSize: 21, fontFamily: font.monoBold, letterSpacing: 1.4 },
  copyBtn: { width: 38, height: 38, borderRadius: 12, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' },

  safe: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', paddingHorizontal: 4 },
  notice: { padding: 14, borderRadius: radius.md, borderWidth: 1 },
  confirm: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', paddingVertical: 4 },
  box: { width: 22, height: 22, borderRadius: 7, borderWidth: 1.5, borderColor: colors.mute, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
});
