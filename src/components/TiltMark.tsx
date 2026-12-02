import { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming, type SharedValue } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { DeviceMotion } from 'expo-sensors';

/**
 * The Intertrain mark as a solid object. It is drawn as a stack of the same shape, tinted from gold at the front to
 * near-black at the back, and the stack leans away from the way you tilt the phone, so it reads as having thickness.
 * On a phone the motion sensors drive it. Anywhere they are not available (web preview, a simulator) it follows the
 * pointer, or drifts slowly on its own. With reduced motion switched on it holds still.
 */
const LOGO = require('../../assets/logo.png');
const LAYERS = 14;
const REACH = 20; // how many points deep the extrusion goes at full unfold
const REST = { x: 0.38, y: 0.46 }; // the lean it has when nothing is moving, so the depth is visible from the first frame

const mix = (a: string, b: string, t: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r, g, bl] = p(a).map((v, i) => Math.round(v + (p(b)[i]! - v) * t));
  return `#${[r, g, bl].map((v) => v!.toString(16).padStart(2, '0')).join('')}`;
};
const SHADES = Array.from({ length: LAYERS }, (_, i) => mix('#CA8A04', '#5A3A04', i / (LAYERS - 1)));
const clamp = (v: number) => Math.max(-1, Math.min(1, v));

type Shared = { x: SharedValue<number>; y: SharedValue<number>; unfold: SharedValue<number> };

function DepthLayer({ i, size, s }: { i: number; size: number; s: Shared }) {
  const style = useAnimatedStyle(() => {
    const k = (i + 1) / LAYERS;
    const reach = REACH * s.unfold.value * k;
    return { transform: [{ translateX: -(REST.x + s.x.value * 0.9) * reach }, { translateY: -(REST.y + s.y.value * 0.9) * reach }] };
  });
  return (
    <Animated.View pointerEvents="none" style={[styles.layer, { width: size, height: size }, style]}>
      <Image source={LOGO} tintColor={SHADES[i]} contentFit="contain" style={styles.fill} />
    </Animated.View>
  );
}

export function TiltMark({ size }: { size: number }) {
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const unfold = useSharedValue(reduced ? 1 : 0);
  const rise = useSharedValue(reduced ? 1 : 0);
  const s: Shared = { x, y, unfold };

  // the one orchestrated moment: the mark lifts in, then its depth unfolds
  useEffect(() => {
    if (reduced) return;
    rise.value = withTiming(1, { duration: 700, easing: Easing.out(Easing.cubic) });
    unfold.value = withDelay(350, withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) }));
  }, [reduced, rise, unfold]);

  // motion input: sensors on a phone, pointer on web, a slow drift when neither exists
  useEffect(() => {
    if (reduced) return;
    let sensor: { remove(): void } | undefined;
    let cancelled = false;
    let drift = false;
    const startDrift = () => {
      if (drift || cancelled) return;
      drift = true;
      x.value = withRepeat(withSequence(withTiming(0.55, { duration: 3600, easing: Easing.inOut(Easing.sin) }), withTiming(-0.55, { duration: 3600, easing: Easing.inOut(Easing.sin) })), -1, true);
      y.value = withRepeat(withSequence(withTiming(-0.3, { duration: 4800, easing: Easing.inOut(Easing.sin) }), withTiming(0.3, { duration: 4800, easing: Easing.inOut(Easing.sin) })), -1, true);
    };

    if (Platform.OS === 'web') {
      const move = (e: PointerEvent) => {
        x.value = withTiming(clamp((e.clientX / window.innerWidth - 0.5) * 2), { duration: 160 });
        y.value = withTiming(clamp((e.clientY / window.innerHeight - 0.5) * 2), { duration: 160 });
      };
      window.addEventListener('pointermove', move);
      startDrift();
      const stopDrift = () => { /* the first pointer move takes over from the drift because it assigns the values */ };
      window.addEventListener('pointermove', stopDrift, { once: true });
      return () => { cancelled = true; window.removeEventListener('pointermove', move); };
    }

    (async () => {
      const ok = await DeviceMotion.isAvailableAsync().catch(() => false);
      if (cancelled) return;
      if (!ok) { startDrift(); return; }
      DeviceMotion.setUpdateInterval(33);
      let base: { b: number; g: number } | null = null;
      sensor = DeviceMotion.addListener(({ rotation }) => {
        if (!rotation) return;
        const { beta, gamma } = rotation;
        if (!base) base = { b: beta, g: gamma };
        // however the phone is held becomes "level", and that slowly re-centres
        base.b += (beta - base.b) * 0.015;
        base.g += (gamma - base.g) * 0.015;
        x.value = withTiming(clamp((gamma - base.g) / 0.45), { duration: 140 });
        y.value = withTiming(clamp((beta - base.b) / 0.45), { duration: 140 });
      });
    })();
    return () => { cancelled = true; sensor?.remove(); };
  }, [reduced, x, y]);

  const group = useAnimatedStyle(() => ({
    opacity: rise.value,
    transform: [
      { perspective: 900 },
      { translateY: (1 - rise.value) * 28 },
      { rotateY: `${x.value * 12}deg` },
      { rotateX: `${-y.value * 10}deg` },
    ],
  }));

  const stage = size * 1.35;
  return (
    <View style={{ width: stage, height: stage, alignItems: 'center', justifyContent: 'center' }} accessible accessibilityRole="image" accessibilityLabel="Intertrain logo">
      <Animated.View style={[{ width: size, height: size }, group]}>
        {SHADES.map((_, idx) => LAYERS - 1 - idx).map((i) => <DepthLayer key={i} i={i} size={size} s={s} />)}
        <Image source={LOGO} contentFit="contain" style={[styles.fill, { width: size, height: size }]} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0 },
  fill: { width: '100%', height: '100%' },
});
