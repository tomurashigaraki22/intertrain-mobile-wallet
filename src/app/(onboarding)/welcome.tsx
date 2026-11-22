import { useEffect } from 'react';
import { Image } from 'expo-image';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, cancelAnimation, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle } from 'react-native-svg';
import { LinearGradient } from 'expo-linear-gradient';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { TiltMark } from '@/components/TiltMark';
import { Rise } from '@/components/motion';
import { colors, font, type } from '@/theme';

const MARK = require('../../../assets/logo.png');

/* Concentric tracks around the mark, each a different gauge and each turning at its own speed and direction,
   like the turntable of an engine shed seen from above. */
function Turntable({ size }: { size: number }) {
  const reduced = useReducedMotion();
  const a = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    a.value = withRepeat(withTiming(1, { duration: 60000, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(a);
  }, [reduced, a]);
  const rings = [
    { r: 0.48, dash: '2 7', w: 1.2, speed: 1, color: 'rgba(242,181,29,0.30)' },
    { r: 0.40, dash: '28 10', w: 1, speed: -1.6, color: 'rgba(245,241,232,0.10)' },
    { r: 0.33, dash: '1 4', w: 2, speed: 2.4, color: 'rgba(242,181,29,0.22)' },
    { r: 0.26, dash: '60 30 4 30', w: 1, speed: -3.2, color: 'rgba(245,241,232,0.14)' },
  ];
  return (
    <View style={{ position: 'absolute', width: size, height: size }} pointerEvents="none">
      {rings.map((g, i) => <Ring key={i} a={a} size={size} {...g} />)}
    </View>
  );
}
function Ring({ a, size, r, dash, w, speed, color }: { a: { value: number }; size: number; r: number; dash: string; w: number; speed: number; color: string }) {
  const style = useAnimatedStyle(() => ({ transform: [{ rotateZ: `${a.value * 360 * speed}deg` }] }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]}>
      <Svg width={size} height={size}><Circle cx={size / 2} cy={size / 2} r={size * r} stroke={color} strokeWidth={w} strokeDasharray={dash} fill="none" /></Svg>
    </Animated.View>
  );
}

export default function Welcome() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const markSize = Math.min(width * 0.44, height * 0.22, 200);

  return (
    <View style={styles.screen}>
      <LinearGradient colors={['#1d180a', colors.bg]} locations={[0, 0.6]} style={StyleSheet.absoluteFill} />

      <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
        <Image source={MARK} contentFit="contain" style={styles.brandMark} />
        <Text style={styles.brand}>Intertrain</Text>
        <View style={{ flex: 1 }} />
        <Text style={type.eyebrow}>Wallet · v1</Text>
      </View>

      <View style={styles.hero}>
        <Turntable size={Math.min(width * 1.05, height * 0.5)} />
        <TiltMark size={markSize} />
      </View>

      <View style={[styles.bottom, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View>
          <Rise delay={650}><Text style={styles.h1} accessibilityRole="header">A wallet that's</Text></Rise>
          <Rise delay={760}><Text style={[styles.h1, { color: colors.gold }]}>only yours.</Text></Rise>
          <Rise delay={900}><Text style={styles.sub}>No account, no email. Your 24-word secret phrase is the only key, and it stays on this phone.</Text></Rise>
        </View>
        <Rise delay={1050} style={styles.actions}>
          <View style={{ gap: 12 }}>
            <Button label="Create a new wallet" onPress={() => router.push('/create')} hint="Makes a new wallet on this phone" />
            <Button label="I already have a wallet" variant="secondary" onPress={() => router.push('/import')} hint="Import with your secret phrase" />
          </View>
        </Rise>
        <Text style={styles.legal}>by WorldStreet</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 22 },
  brandMark: { width: 24, height: 22 },
  brand: { ...type.headline, fontFamily: font.bold, fontSize: 18 },
  hero: { flex: 1, minHeight: 220, alignItems: 'center', justifyContent: 'center' },
  bottom: { paddingHorizontal: 22, gap: 26 },
  h1: { ...type.hero, fontSize: 40, lineHeight: 44 },
  sub: { ...type.callout, color: colors.mute, marginTop: 12, maxWidth: 340 },
  actions: { paddingBottom: 6 },
  legal: { ...type.eyebrow, textAlign: 'center', color: colors.faint, marginTop: -10 },
});
