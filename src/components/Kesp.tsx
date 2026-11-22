import { StyleSheet, Text, View } from 'react-native';
import { colors, font } from '@/theme';

const FACE = { '500': font.medium, '600': font.semibold, '700': font.bold } as const;

/* The asset is always shown as a capital K with a raised ESP. The chain's own ticker is still WSK. */
export function Kesp({ size = 16, color = colors.ink, weight = '700' }: { size?: number; color?: string; weight?: '500' | '600' | '700' }) {
  const fontFamily = FACE[weight];
  return (
    <View style={styles.row} accessible accessibilityLabel="K E S P">
      <Text style={{ fontSize: size, fontFamily, color, lineHeight: size * 1.15 }}>K</Text>
      <Text style={{ fontSize: size * 0.5, fontFamily, color, lineHeight: size * 0.62, marginLeft: size * 0.05, letterSpacing: size * 0.03 }}>ESP</Text>
    </View>
  );
}
const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'flex-start' } });
