import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { ViewIcon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { colors, font, radius } from '@/theme';
import { tap } from '@/lib/haptics';

const GLYPHS = 'abcdefghijklmnopqrstuvwxyz';

/* A word that resolves out of noise: letters cycle and then lock in from left to right. */
function Decode({ word, delay }: { word: string; delay: number }) {
  const reduced = useReducedMotion();
  const [shown, setShown] = useState(reduced ? word : '');
  useEffect(() => {
    if (reduced) return;
    let frame = 0;
    const cleanup = { current: () => {} };
    const start = setTimeout(() => {
      const iv = setInterval(() => {
        frame++;
        const locked = Math.floor(frame / 2);
        setShown(word.split('').map((c, i) => (i < locked ? c : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]!)).join(''));
        if (locked >= word.length) clearInterval(iv);
      }, 38);
      cleanup.current = () => clearInterval(iv);
    }, delay);
    return () => { clearTimeout(start); cleanup.current(); };
  }, [word, delay, reduced]);
  return <Text style={styles.w}>{shown}</Text>;
}

/* Numbered words in two columns. While hidden, the words are not rendered at all: a pair of sliding doors covers the
   grid, and tapping parts them like carriage doors while the words decode behind. */
export function PhraseGrid({ words, hidden, onReveal }: { words: string[]; hidden?: boolean; onReveal?: () => void }) {
  const reduced = useReducedMotion();
  const [w, setW] = useState(0);
  const [opening, setOpening] = useState(false);
  const doors = hidden || opening;
  const open = useSharedValue(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const reveal = () => {
    tap();
    setOpening(true);
    open.value = withTiming(1, { duration: reduced ? 0 : 720, easing: Easing.bezier(0.7, 0, 0.2, 1) });
    timer.current = setTimeout(() => setOpening(false), reduced ? 0 : 760);
    onReveal?.(); // words render now, behind the doors, so they are decoding as the doors part
  };

  const left = useAnimatedStyle(() => ({ transform: [{ translateX: -open.value * (w / 2 + 8) }] }));
  const right = useAnimatedStyle(() => ({ transform: [{ translateX: open.value * (w / 2 + 8) }] }));

  return (
    <View style={styles.box} onLayout={(e) => setW(e.nativeEvent.layout.width)}>
      <View style={styles.grid}>
        {words.map((word, i) => (
          <View key={i} style={styles.cell}>
            <Text style={styles.n}>{String(i + 1).padStart(2, '0')}</Text>
            {hidden ? <Text style={[styles.w, { color: colors.faint }]}>······</Text> : <Decode word={word} delay={180 + (i % 2) * 40 + Math.floor(i / 2) * 32} />}
          </View>
        ))}
      </View>
      {doors && (
        <Pressable onPress={reveal} disabled={!hidden} style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel="Reveal secret phrase">
          <Animated.View style={[styles.door, styles.doorL, left]}><View style={styles.seam} /></Animated.View>
          <Animated.View style={[styles.door, styles.doorR, right]}><View style={[styles.seam, { left: 0, right: undefined }]} /></Animated.View>
          {hidden && (
            <View style={styles.label} pointerEvents="none">
              <View style={styles.eye}><Icon icon={ViewIcon} size={26} color={colors.gold} /></View>
              <Text style={styles.coverTitle}>Tap to open</Text>
              <Text style={styles.coverSub}>Make sure no one can see your screen</Text>
            </View>
          )}
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.lg, overflow: 'hidden' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8 },
  cell: { width: '48.6%', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.surface, borderRadius: radius.sm, paddingVertical: 12, paddingHorizontal: 12, borderWidth: 1, borderColor: colors.lineSoft },
  n: { width: 22, color: colors.goldDeep, fontSize: 12, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
  w: { color: colors.ink, fontSize: 16, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
  door: { position: 'absolute', top: 0, bottom: 0, width: '50%', backgroundColor: colors.surface2 },
  doorL: { left: 0, borderRightWidth: 1, borderRightColor: colors.line },
  doorR: { right: 0, borderLeftWidth: 1, borderLeftColor: colors.line },
  seam: { position: 'absolute', right: 0, top: '30%', bottom: '30%', width: 3, borderRadius: 2, backgroundColor: colors.goldLine },
  label: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 6 },
  eye: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.goldLine, marginBottom: 6 },
  coverTitle: { color: colors.ink, fontSize: 17, fontFamily: font.semibold },
  coverSub: { color: colors.mute, fontSize: 13, fontFamily: font.regular },
});
