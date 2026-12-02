import { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, interpolateColor, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { ArrowLeft02Icon } from '@hugeicons/core-free-icons';
import { Icon, type IconSvgElement } from '@/components/Icon';
import { colors, font } from '@/theme';
import { select, warn } from '@/lib/haptics';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'bio', '0', 'del'] as const;
const CAR = 26, GAP = 8;

/* One carriage on the rail. When its digit is entered it rolls in from the right, brakes into its slot and
   bumps the carriage ahead of it (that is the coupling). On a wrong code the whole train derails. */
function Car({ i, filled, derail }: { i: number; filled: boolean; derail: SharedValue<number> }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(filled ? 1 : 0);
  const bump = useSharedValue(0);
  const roll = useSharedValue(0); // how far up the line the carriage still is; only non-zero while it is arriving
  useEffect(() => {
    p.value = filled ? (reduced ? 1 : withTiming(1, { duration: 300, easing: Easing.bezier(0.1, 0.8, 0.25, 1) })) : withTiming(0, { duration: 140 });
    if (filled && !reduced) { roll.value = 34; roll.value = withTiming(0, { duration: 320, easing: Easing.bezier(0.1, 0.8, 0.25, 1) }); }
  }, [filled, reduced, p, roll]);
  useEffect(() => {
    // the next car arriving couples onto this one: a short squeeze
    if (filled && !reduced) bump.value = withDelay(240, withSequence(withTiming(1, { duration: 70 }), withSpring(0, { damping: 9, stiffness: 300 })));
  }, [filled, reduced, bump]);

  const body = useAnimatedStyle(() => {
    const d = derail.value;
    const dir = i % 2 === 0 ? -1 : 1;
    return {
      opacity: 0.55 + p.value * 0.45,
      backgroundColor: interpolateColor(d, [0, 1], [interpolateColor(p.value, [0, 0.3], [colors.faint, colors.gold]), colors.down]),
      transform: [
        { translateX: roll.value - bump.value * 2.5 },
        { translateY: d * (8 + i * 2.5) },
        { rotateZ: `${d * dir * (10 + i * 4)}deg` },
        { scaleX: 1 - bump.value * 0.12 },
        { scaleY: 0.45 + p.value * 0.55 },
      ],
    };
  });
  return <Animated.View style={[styles.car, body]} />;
}

function Key({ k, empty, disabled, onPress, bioIcon }: { k: (typeof KEYS)[number]; empty: boolean; disabled?: boolean; onPress: () => void; bioIcon: IconSvgElement }) {
  const flip = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ perspective: 400 }, { rotateX: `${flip.value * 360}deg` }] }));
  const digit = k !== 'del' && k !== 'bio';
  return (
    <Pressable disabled={empty || disabled} onPress={onPress}
      onPressIn={() => { if (digit) { flip.value = 0; flip.value = withTiming(1, { duration: 380, easing: Easing.bezier(0.3, 0, 0.1, 1) }); } }}
      accessibilityRole="button" accessibilityLabel={k === 'del' ? 'Delete' : k === 'bio' ? 'Use biometrics' : k}
      style={({ pressed }) => [styles.key, digit && styles.keyDigit, pressed && !empty && { backgroundColor: colors.surface3 }]}>
      <Animated.View style={style}>
        {k === 'del' ? <Icon icon={ArrowLeft02Icon} size={26} />
          : k === 'bio' ? (empty ? null : <Icon icon={bioIcon} size={30} color={colors.gold} />)
          : <Text style={styles.num}>{k}</Text>}
      </Animated.View>
    </Pressable>
  );
}

/* Six carriages on a rail and a keypad whose digits flip over like timetable slats. `shake` bumps when a code is wrong. */
export function PinPad({ value, onChange, length = 6, onBiometric, biometricIcon, shake = 0, disabled }: {
  value: string; onChange: (v: string) => void; length?: number; onBiometric?: () => void; biometricIcon?: IconSvgElement; shake?: number; disabled?: boolean;
}) {
  const derail = useSharedValue(0);
  useEffect(() => {
    if (!shake) return;
    warn();
    derail.value = withSequence(withTiming(1, { duration: 180, easing: Easing.out(Easing.quad) }), withDelay(380, withSpring(0, { damping: 12, stiffness: 140 })));
  }, [shake, derail]);

  const hit = (k: (typeof KEYS)[number]) => {
    if (disabled) return;
    if (k === 'bio') { onBiometric?.(); return; }
    select();
    if (k === 'del') onChange(value.slice(0, -1));
    else if (value.length < length) onChange(value + k);
  };

  return (
    <View style={styles.wrap}>
      <View accessible accessibilityLabel={`${value.length} of ${length} digits entered`} style={styles.rail}>
        <View style={[styles.track, { width: length * (CAR + GAP) + 20 }]} />
        <View style={styles.cars}>
          {Array.from({ length }, (_, i) => <Car key={i} i={i} filled={i < value.length} derail={derail} />)}
        </View>
      </View>
      <View style={styles.grid}>
        {KEYS.map((k) => (
          <Key key={k} k={k} empty={k === 'bio' && !onBiometric} disabled={disabled} onPress={() => hit(k)} bioIcon={biometricIcon ?? ArrowLeft02Icon} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 46 },
  rail: { height: 28, alignItems: 'center', justifyContent: 'center' },
  track: { position: 'absolute', top: 20, height: 2, borderRadius: 1, backgroundColor: colors.line },
  cars: { flexDirection: 'row', gap: GAP },
  car: { width: CAR, height: 12, borderRadius: 4 },
  grid: { width: 300, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 14 },
  key: { width: 82, height: 68, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  keyDigit: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft },
  num: { fontSize: 28, fontFamily: font.mono, fontVariant: ['tabular-nums'], color: colors.ink },
});
