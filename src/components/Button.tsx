import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { colors, font, radius } from '@/theme';
import { press, tap } from '@/lib/haptics';
import { RailSpinner } from '@/components/motion';

type Variant = 'primary' | 'secondary' | 'danger';
type Props = { label: string; onPress: () => void; variant?: Variant; disabled?: boolean; loading?: boolean; hint?: string };

/* WorldStreet button: pill-shaped. The primary is solid gold (one per view); secondary is a ghost with a hairline
   ring; danger is a red ghost. Pressing darkens the gold and nudges the pill down a pixel, decelerating, no bounce. */
const SKIN: Record<Variant, { bg: string; pressed: string; ink: string; ring?: string }> = {
  primary: { bg: colors.gold, pressed: colors.goldDeep, ink: colors.onGold },
  secondary: { bg: 'transparent', pressed: colors.surface2, ink: colors.ink, ring: colors.fieldBorder },
  danger: { bg: 'transparent', pressed: colors.downSoft, ink: colors.down, ring: 'rgba(239,68,68,0.4)' },
};
const ease = { duration: 140, easing: Easing.bezier(0.22, 1, 0.36, 1) };

export function Button({ label, onPress, variant = 'primary', disabled, loading, hint }: Props) {
  const down = useSharedValue(0);
  const lift = useAnimatedStyle(() => ({ transform: [{ translateY: down.value }] }));
  const off = disabled || loading;
  const s = SKIN[variant];
  const dim = disabled && !loading;
  return (
    <Animated.View style={lift}>
      <Pressable
        accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} accessibilityState={{ disabled: !!off, busy: !!loading }}
        disabled={off}
        onPressIn={() => { down.set(withTiming(1, ease)); (variant === 'primary' ? press : tap)(); }}
        onPressOut={() => { down.set(withTiming(0, ease)); }}
        onPress={onPress}
        style={({ pressed }) => [
          styles.base,
          { backgroundColor: pressed ? s.pressed : s.bg },
          s.ring && { borderWidth: 1, borderColor: s.ring },
          dim && (variant === 'primary' ? styles.offSolid : styles.offGhost),
        ]}
      >
        {loading
          ? <RailSpinner size={26} color={s.ink} />
          : <View style={styles.row}><Text style={[styles.label, { color: dim ? 'rgba(255,255,255,0.35)' : s.ink }]}>{label}</Text></View>}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  base: { height: 52, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { fontSize: 16, fontFamily: font.medium, letterSpacing: -0.2 },
  // disabled: the gold drains to a quiet surface, as in the system
  offSolid: { backgroundColor: colors.surface3 },
  offGhost: { opacity: 0.5 },
});
