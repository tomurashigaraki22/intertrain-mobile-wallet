import { StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { colors, font } from '@/theme';

const MARK = require('../../assets/logo.png');

/* K-ESP gets the Intertrain mark on a gold-rimmed disc; other tokens get their first letter on a plain one. */
export function TokenIcon({ symbol, size = 44 }: { symbol: string; size?: number }) {
  const disc = { width: size, height: size, borderRadius: size / 2 };
  if (symbol === 'WSK' || symbol === 'KESP') {
    return <View style={[styles.disc, disc, styles.kesp]}><Image source={MARK} contentFit="contain" style={{ width: size * 0.54, height: size * 0.54 }} /></View>;
  }
  return <View style={[styles.disc, disc]}><Text style={{ color: colors.ink, fontFamily: font.bold, fontSize: size * 0.4 }}>{symbol.slice(0, 1)}</Text></View>;
}
const styles = StyleSheet.create({
  disc: { backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.lineSoft },
  kesp: { backgroundColor: colors.goldSoft, borderColor: colors.goldLine },
});
