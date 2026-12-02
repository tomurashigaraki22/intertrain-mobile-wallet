import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { Header } from '@/components/Header';
import { Rise } from '@/components/motion';
import { colors, font, radius, type } from '@/theme';
import { select, success, warn } from '@/lib/haptics';
import { useSession } from '@/lib/wallet/session';

const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j]!, b[i]!]; } return b; };

/* One leg of the journey: it fills from the left like a train covering the distance between two stations. */
function Leg({ done }: { done: boolean }) {
  const p = useSharedValue(done ? 1 : 0);
  useEffect(() => { p.value = withTiming(done ? 1 : 0, { duration: 520, easing: Easing.bezier(0.5, 0, 0.2, 1) }); }, [done, p]);
  const fill = useAnimatedStyle(() => ({ transform: [{ scaleX: p.value }] }));
  return <View style={styles.leg}><Animated.View style={[styles.legFill, { transformOrigin: 'left' }, fill]} /></View>;
}

/* A wrong choice is crossed out with a pen stroke and the tile kicks back, instead of shaking. */
function Option({ word, wrong, onPress }: { word: string; wrong: boolean; onPress: () => void }) {
  const strike = useSharedValue(0);
  const kick = useSharedValue(0);
  useEffect(() => {
    if (!wrong) { strike.value = 0; return; }
    strike.value = withTiming(1, { duration: 260, easing: Easing.out(Easing.quad) });
    kick.value = withSequence(withTiming(1, { duration: 90 }), withSpring(0, { damping: 8, stiffness: 240 }));
  }, [wrong, strike, kick]);
  const line = useAnimatedStyle(() => ({ transform: [{ scaleX: strike.value }, { rotateZ: '-4deg' }] }));
  const tile = useAnimatedStyle(() => ({ transform: [{ rotateZ: `${kick.value * -3}deg` }, { translateY: kick.value * 3 }] }));
  return (
    <Animated.View style={[{ width: '48.6%' }, tile]}>
      <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.opt, wrong && styles.optWrong, pressed && { backgroundColor: colors.surface2 }]}>
        <View>
          <Text style={[styles.optText, wrong && { color: colors.mute }]}>{word}</Text>
          <Animated.View style={[styles.strike, { transformOrigin: 'left' }, line]} />
        </View>
      </Pressable>
    </Animated.View>
  );
}

/* Three spot checks: pick word #n from six choices. Proves the phrase was written down before it is relied on. */
export default function Verify() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { pending } = useSession();
  const words = useMemo(() => pending.phrase?.split(' ') ?? [], [pending.phrase]);
  const quiz = useMemo(() => {
    const idx = shuffle(words.map((_, i) => i)).slice(0, 3).sort((a, b) => a - b);
    return idx.map((i) => ({ i, options: shuffle([words[i]!, ...shuffle(words.filter((_, j) => j !== i)).filter((w) => w !== words[i]).slice(0, 5)]) }));
  }, [words]);
  const [step, setStep] = useState(0);
  const [wrong, setWrong] = useState<string | null>(null);

  const q = quiz[step];
  const pick = (w: string) => {
    if (!q) return;
    if (w === words[q.i]) {
      select(); setWrong(null);
      if (step === quiz.length - 1) { success(); router.push('/passcode'); } else setStep(step + 1);
    } else { warn(); setWrong(w); }
  };

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + 16 }]}>
      <Header title="Confirm secret phrase" onBack={() => router.back()} />
      <View style={styles.progress}>{quiz.map((_, i) => <Leg key={i} done={i <= step} />)}</View>
      {q && (
        <View key={step} style={styles.body}>
          <Rise><Text style={styles.ask}>Select word <Text style={{ color: colors.gold, fontFamily: font.monoBold, fontVariant: ['tabular-nums'] }}>#{String(q.i + 1).padStart(2, '0')}</Text></Text></Rise>
          <Rise delay={80}><Text style={styles.lead}>From the secret phrase you just wrote down.</Text></Rise>
          <View style={styles.grid}>
            {q.options.map((w) => <Option key={w} word={w} wrong={wrong === w} onPress={() => pick(w)} />)}
          </View>
          {wrong && <Text style={styles.err}>That's not word #{q.i + 1}. Check what you wrote down.</Text>}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  progress: { flexDirection: 'row', gap: 6, paddingHorizontal: 22, marginTop: 4 },
  leg: { flex: 1, height: 4, borderRadius: 2, backgroundColor: colors.surface2, overflow: 'hidden' },
  legFill: { ...StyleSheet.absoluteFill, backgroundColor: colors.gold },
  body: { paddingHorizontal: 22, paddingTop: 40, gap: 8 },
  ask: { ...type.title },
  lead: { ...type.callout, color: colors.mute },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10, marginTop: 28 },
  opt: { height: 56, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.lineSoft },
  optWrong: { borderColor: 'rgba(239,68,68,0.5)', backgroundColor: colors.downSoft },
  optText: { color: colors.ink, fontSize: 16, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
  strike: { position: 'absolute', left: -4, right: -4, top: '50%', height: 2, borderRadius: 1, backgroundColor: colors.down },
  err: { ...type.footnote, color: colors.down, marginTop: 14 },
});
