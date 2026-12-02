import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { Add01Icon, Search01Icon } from '@hugeicons/core-free-icons';
import { Header } from '@/components/Header';
import { Icon } from '@/components/Icon';
import { Rise } from '@/components/motion';
import { colors, font, radius, type } from '@/theme';
import { tap } from '@/lib/haptics';

type QA = { q: string; a: string };
const SECTIONS: Array<{ title: string; items: QA[] }> = [
  {
    title: 'Basics',
    items: [
      { q: 'What is K-ESP?', a: 'K-ESP is the asset this wallet holds and sends on the Intertrain network. 1 K-ESP is worth $1.00, so your balance in K-ESP and in dollars is the same number.' },
      { q: 'Do I need an account or an email?', a: 'No. There is no sign-up. Your wallet is created on this phone and your 24-word secret phrase is the only key to it.' },
      { q: 'Which network does this wallet use?', a: 'Intertrain. Only send assets on the Intertrain network to your address. Assets sent from another network may not arrive.' },
    ],
  },
  {
    title: 'Security',
    items: [
      { q: 'What is my secret phrase?', a: 'It is the 24 words you saw when you created the wallet. Anyone who has them can take everything in the wallet, and they are the only way to get it back if you lose this phone. Write them on paper and keep them offline. WorldStreet can never see or recover them and will never ask for them.' },
      { q: 'How do I see my secret phrase again?', a: 'Go to Settings, then Secret phrase. You will be asked for Face ID or your passcode first.' },
      { q: 'I forgot my passcode. What now?', a: 'On the unlock screen, tap "Forgot passcode?" to remove the wallet from this phone, then import it again with your secret phrase and choose a new passcode. Wrong guesses only slow you down; the wallet is never wiped on its own.' },
      { q: 'Why did the app lock itself?', a: 'For your safety the wallet locks when it has been in the background for more than a minute. Unlock it with your passcode or Face ID.' },
      { q: 'Can I use Face ID or Touch ID?', a: 'Yes. Turn it on in Settings under Security. You can use it to unlock the app and approve sends. Your passcode always works too.' },
      { q: 'I lost my phone or got a new one.', a: 'Install Kash Wallet on the new phone, tap "I already have a wallet" and enter your secret phrase. Both 12- and 24-word phrases work, including phrases from the Intertrain web wallet.' },
    ],
  },
  {
    title: 'Sending & receiving',
    items: [
      { q: 'How do I send K-ESP?', a: 'Tap Send, then enter an Intertrain address or someone\'s @username, or scan their QR code. Enter the amount, check the details on the confirm screen and approve with Face ID or your passcode.' },
      { q: 'Is there a fee?', a: 'Each send pays a small network fee. It is shown on the confirm screen before you approve. "Max" fills in your full balance minus the fee.' },
      { q: 'Can I undo a send?', a: 'No. Once a send is confirmed on the network it cannot be reversed, so check the recipient on the confirm screen before you approve.' },
      { q: 'How do I receive?', a: 'Tap Receive to show your QR code and address. Let the sender scan the code, or copy or share the address with them.' },
      { q: 'My send is not in my activity yet.', a: 'New sends show as Pending until the network history catches up, which is usually quick. Pull down on the home screen to refresh.' },
    ],
  },
  {
    title: 'Buying',
    items: [
      { q: 'How do I buy K-ESP?', a: 'Tap Buy and enter an amount in naira (the minimum is ₦1,500). You will see the rate and how much K-ESP you get. Continue to get bank details, then transfer exactly the amount shown from your own bank app.' },
      { q: 'How long does a purchase take?', a: 'Your K-ESP is sent to this wallet automatically once your transfer arrives, usually within a few minutes. You can close the screen; it will still arrive.' },
      { q: 'My order expired or needs review.', a: 'Nothing is lost. If you paid after the order expired, or paid a different amount, the order is checked by hand. Contact support with your order number, shown on the payment screen.' },
    ],
  },
];

/* One question. Opening it lays a short length of gold track down the left edge and the answer rises up beside it. */
function Item({ n, qa, open, onToggle }: { n: number; qa: QA; open: boolean; onToggle: () => void }) {
  const reduced = useReducedMotion();
  const turn = useSharedValue(open ? 1 : 0);
  const lay = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    turn.value = reduced ? (open ? 1 : 0) : withSpring(open ? 1 : 0, { damping: 13, stiffness: 180 });
    lay.value = open ? (reduced ? 1 : withTiming(1, { duration: 520, easing: Easing.bezier(0.3, 0, 0.1, 1) })) : 0;
  }, [open, reduced, turn, lay]);
  // the plus turns a quarter and a half into a cross, like a points lever being thrown
  const lever = useAnimatedStyle(() => ({ transform: [{ rotateZ: `${turn.value * 135}deg` }] }));
  const rail = useAnimatedStyle(() => ({ transform: [{ scaleY: lay.value }] }));
  return (
    <Animated.View layout={reduced ? undefined : LinearTransition.duration(260)} style={[styles.item, open && styles.itemOpen]}>
      <Pressable onPress={() => { tap(); onToggle(); }} style={styles.qRow} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel={qa.q}>
        <Text style={[styles.num, open && { color: colors.gold }]}>{String(n).padStart(2, '0')}</Text>
        <Text style={styles.q}>{qa.q}</Text>
        <Animated.View style={[styles.lever, open && styles.leverOpen, lever]}><Icon icon={Add01Icon} size={16} color={open ? colors.onGold : colors.mute} strokeWidth={2} /></Animated.View>
      </Pressable>
      {open && (
        <View style={styles.aRow}>
          <Animated.View style={[styles.rail, { transformOrigin: 'top' }, rail]} />
          <Rise delay={90} style={{ flex: 1 }}><Text style={styles.a}>{qa.a}</Text></Rise>
        </View>
      )}
    </Animated.View>
  );
}

/* Frequently asked questions, grouped like a timetable and searchable. */
export default function Faq() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const sections = useMemo(() => {
    const t = query.trim().toLowerCase();
    if (!t) return SECTIONS;
    return SECTIONS.map((s) => ({ ...s, items: s.items.filter((x) => `${x.q} ${x.a}`.toLowerCase().includes(t)) })).filter((s) => s.items.length);
  }, [query]);
  let n = 0;

  return (
    <View style={styles.screen}>
      <Header title="Help" onBack={() => router.back()} icon="close" inset={false} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 30 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <Rise><Text style={[type.hero, { marginTop: 6 }]}>Questions,</Text></Rise>
        <Rise delay={90}><Text style={[type.hero, { color: colors.gold }]}>answered.</Text></Rise>
        <View style={styles.search}>
          <Icon icon={Search01Icon} size={18} color={colors.mute} />
          <TextInput value={query} onChangeText={setQuery} placeholder="Search questions" placeholderTextColor={colors.faint} style={styles.searchInput}
            autoCorrect={false} autoCapitalize="none" returnKeyType="search" accessibilityLabel="Search questions" clearButtonMode="while-editing" />
        </View>
        {sections.map((s) => (
          <View key={s.title} style={{ marginTop: 22, gap: 8 }}>
            <Text style={[type.eyebrow, { marginLeft: 6 }]}>{s.title}</Text>
            {s.items.map((qa) => {
              n++;
              return <Item key={qa.q} n={n} qa={qa} open={open === qa.q} onToggle={() => setOpen((o) => (o === qa.q ? null : qa.q))} />;
            })}
          </View>
        ))}
        {sections.length === 0 && <Text style={styles.empty}>Nothing matches "{query.trim()}". Try another word.</Text>}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 20, height: 52, paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft },
  searchInput: { flex: 1, color: colors.ink, fontSize: 16, fontFamily: font.regular, height: '100%' },
  item: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.lineSoft, overflow: 'hidden' },
  itemOpen: { borderColor: colors.goldLine, backgroundColor: colors.goldSoft },
  qRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 16, paddingHorizontal: 16 },
  num: { width: 22, color: colors.faint, fontSize: 12, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
  q: { flex: 1, color: colors.ink, fontSize: 16, fontFamily: font.semibold, lineHeight: 21 },
  lever: { width: 30, height: 30, borderRadius: 10, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  leverOpen: { backgroundColor: colors.gold },
  aRow: { flexDirection: 'row', gap: 14, paddingLeft: 26, paddingRight: 18, paddingBottom: 18 },
  rail: { width: 2, borderRadius: 1, backgroundColor: colors.gold },
  a: { ...type.callout, color: colors.mute, lineHeight: 23 },
  empty: { ...type.footnote, textAlign: 'center', marginTop: 40 },
});
