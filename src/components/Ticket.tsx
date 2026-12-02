import { useEffect, type ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import { DrawCheck } from '@/components/motion';
import { colors, font, radius, type } from '@/theme';
import { tap } from '@/lib/haptics';

/**
 * The receipt for a finished send or purchase, made as a ticket.
 * It feeds out of a slot at the top like a ticket machine printing it, the check is drawn on, and then the stub
 * tears off along the perforation and comes to rest slightly askew.
 */
export function Ticket({ eyebrow, title, children, stub }: { eyebrow: string; title: ReactNode; children?: ReactNode; stub: Array<[string, string]> }) {
  const reduced = useReducedMotion();
  const feed = useSharedValue(reduced ? 1 : 0);
  const tear = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    feed.value = withSequence(withTiming(0.55, { duration: 380, easing: Easing.out(Easing.quad) }), withDelay(90, withTiming(1, { duration: 520, easing: Easing.bezier(0.2, 0.8, 0.2, 1) })));
    tear.value = withDelay(1500, withSpring(1, { damping: 7, stiffness: 70, mass: 0.9 }));
    const t = setTimeout(tap, 1520);
    return () => clearTimeout(t);
  }, [reduced, feed, tear]);

  const body = useAnimatedStyle(() => ({ transform: [{ translateY: (feed.value - 1) * 420 }] }));
  const stubStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: tear.value * 16 }, { translateX: tear.value * 6 }, { rotateZ: `${tear.value * 4.5}deg` }],
  }));

  return (
    <View style={styles.wrap}>
      <View style={styles.slot} />
      <View style={styles.window}>
        <Animated.View style={body}>
          <View style={styles.main}>
            <View style={styles.seal}><DrawCheck size={40} delay={reduced ? 0 : 950} /></View>
            <Text style={[type.eyebrow, { marginTop: 18 }]}>{eyebrow}</Text>
            <View style={{ marginTop: 6 }}>{title}</View>
            {children}
          </View>
          <Animated.View style={[styles.stubWrap, stubStyle]}>
            <View style={styles.perf}>
              <View style={[styles.notch, { left: -12 }]} />
              <View style={styles.dashes}>{Array.from({ length: 22 }, (_, i) => <View key={i} style={styles.dash} />)}</View>
              <View style={[styles.notch, { right: -12 }]} />
            </View>
            <View style={styles.stub}>
              {stub.map(([k, v]) => (
                <View key={k} style={styles.stubRow}><Text style={type.eyebrow}>{k}</Text><Text style={styles.stubVal} numberOfLines={1}>{v}</Text></View>
              ))}
            </View>
          </Animated.View>
        </Animated.View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignSelf: 'stretch', alignItems: 'center' },
  slot: { width: '92%', height: 8, borderRadius: 4, backgroundColor: '#000', borderWidth: 1, borderColor: colors.line, zIndex: 2 },
  window: { alignSelf: 'stretch', marginTop: -4, overflow: 'hidden', paddingHorizontal: 10, paddingBottom: 40 },
  main: { backgroundColor: colors.surface, borderTopLeftRadius: 6, borderTopRightRadius: 6, paddingTop: 34, paddingBottom: 26, alignItems: 'center', paddingHorizontal: 20 },
  seal: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.gold, alignItems: 'center', justifyContent: 'center' },
  stubWrap: { transformOrigin: 'left top' },
  perf: { height: 22, backgroundColor: colors.surface, justifyContent: 'center' },
  notch: { position: 'absolute', top: -1, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.bg },
  dashes: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 18 },
  dash: { width: 6, height: 2, borderRadius: 1, backgroundColor: colors.line },
  stub: { backgroundColor: colors.surface, borderBottomLeftRadius: radius.md, borderBottomRightRadius: radius.md, paddingHorizontal: 20, paddingTop: 6, paddingBottom: 18, gap: 10 },
  stubRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 16 },
  stubVal: { color: colors.ink, fontFamily: font.mono, fontVariant: ['tabular-nums'], fontSize: 13, flexShrink: 1 },
});
