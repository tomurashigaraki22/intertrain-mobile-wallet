import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Key01Icon, SecurityCheckIcon, SquareLock02Icon, ViewOffSlashIcon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { DrawCheck, Rise } from '@/components/motion';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/Header';
import { Button } from '@/components/Button';
import { colors, radius, type } from '@/theme';
import { select } from '@/lib/haptics';
import { makeMnemonic } from '@/lib/wallet/core';
import { useSession } from '@/lib/wallet/session';

const TERMS = [
  { icon: Key01Icon, text: 'If I lose my secret phrase, my funds are lost forever.' },
  { icon: ViewOffSlashIcon, text: 'If I share my secret phrase with anyone, they can take my funds.' },
  { icon: SecurityCheckIcon, text: "WorldStreet can never see or recover my secret phrase. It's only stored on this phone." },
] as const;

/* Before the phrase is shown: the three things everyone must understand, each confirmed. */
export default function Create() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { setPending } = useSession();
  const [ok, setOk] = useState<boolean[]>(TERMS.map(() => false));
  const [busy, setBusy] = useState(false);
  const all = ok.every(Boolean);

  const go = async () => {
    setBusy(true);
    await new Promise((r) => setTimeout(r, 30));
    try { setPending(makeMnemonic(), 'create'); router.push('/phrase'); } finally { setBusy(false); }
  };

  return (
    <View style={styles.screen}>
      <Header onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body}>
        <View style={styles.badge}><Icon icon={SquareLock02Icon} size={30} color={colors.gold} /></View>
        <Rise><Text style={styles.h1}>Back up your wallet</Text></Rise>
        <Text style={styles.lead}>Next you'll see your 24-word secret phrase. It's the only way to get your wallet back if you lose this phone.</Text>
        <View style={styles.list}>
          {TERMS.map((t, i) => (
            <Pressable key={t.text} onPress={() => { select(); setOk((o) => o.map((v, j) => (j === i ? !v : v))); }} accessibilityRole="checkbox" accessibilityState={{ checked: ok[i] }} style={[styles.term, ok[i] && styles.termOn]}>
              <Icon icon={t.icon} size={22} color={ok[i] ? colors.gold : colors.mute} />
              <Text style={styles.termText}>{t.text}</Text>
              <View style={[styles.check, ok[i] && styles.checkOn]}><DrawCheck size={18} on={ok[i]} /></View>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Button label="Show my secret phrase" disabled={!all} loading={busy} onPress={go} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 22, paddingTop: 8, gap: 14, paddingBottom: 24 },
  badge: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  h1: { ...type.title },
  lead: { ...type.callout, color: colors.mute },
  list: { gap: 10, marginTop: 12 },
  term: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft },
  termOn: { borderColor: colors.goldLine, backgroundColor: colors.goldSoft },
  termText: { ...type.callout, flex: 1 },
  check: { width: 26, height: 26, borderRadius: 9, borderWidth: 1.5, borderColor: colors.faint, alignItems: 'center', justifyContent: 'center' },
  checkOn: { backgroundColor: colors.gold, borderColor: colors.gold },
  foot: { paddingHorizontal: 22, paddingTop: 10 },
});
