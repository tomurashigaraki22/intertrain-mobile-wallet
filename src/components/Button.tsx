import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { colors, font, radius } from '@/theme';
import { press, tap } from '@/lib/haptics';
import { RailSpinner } from '@/components/motion';

type Variant = 'primary' | 'secondary' | 'danger';
type Props = { label: string; onPress: () => void; variant?: Variant; disabled?: boolean; loading?: boolean; hint?: string };

const SKIN: Record<Variant, { face: string; edge: string; ink: string }> = {
  primary: { face: colors.gold, edge: colors.goldDeep, ink: colors.onGold },
  secondary: { face: colors.surface2, edge: '#0F0D0A', ink: colors.ink },
  danger: { face: '#2B1512', edge: '#160A09', ink: colors.down },
};
const DEPTH = 4;

/* A physical key: the face sits on a visible edge and travels down onto it when pressed, then springs back up. */
export function Button({ label, onPress, variant = 'primary', disabled, loading, hint }: Props) {
  const sink = useSharedValue(0);
  const face = useAnimatedStyle(() => ({ transform: [{ translateY: sink.value * (DEPTH - 1) }] }));
  const off = disabled || loading;
  const s = SKIN[variant];
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled: !!off, busy: !!loading }}
      disabled={off}
      onPressIn={() => { sink.value = withTiming(1, { duration: 70 }); (variant === 'primary' ? press : tap)(); }}
      onPressOut={() => { sink.value = withSpring(0, { damping: 11, stiffness: 340, mass: 0.6 }); }}
      onPress={onPress}
      style={[styles.base, { backgroundColor: s.edge }, off && styles.off]}
    >
      <Animated.View style={[styles.face, { backgroundColor: s.face }, variant === 'secondary' && styles.secondaryFace, face]}>
        {loading
          ? <RailSpinner size={26} color={s.ink} />
          : <View style={styles.row}><Text style={[styles.label, { color: s.ink }]}>{label}</Text></View>}
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { height: 56 + DEPTH, borderRadius: radius.pill, paddingBottom: DEPTH },
  face: { height: 56, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  secondaryFace: { borderWidth: 1, borderColor: colors.lineSoft },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontSize: 17, fontFamily: font.semibold, letterSpacing: -0.1 },
  off: { opacity: 0.35 },
});
