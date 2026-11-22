/**
 * The motion vocabulary of the app. Everything moves like a piece of rail hardware, never like a web page:
 *  - FlapNumber   digits roll forward through the drum like a mechanical departure board, column by column
 *  - RailLoader   a lit "train" segment running laps around a track (used for waiting, scanning, sending)
 *  - Rise         text lifts out from behind a mask line, like a board slat turning over
 *  - DrawCheck    a check mark drawn stroke by stroke with a pen, not popped in
 *  - useTilt      the phone's tilt as two shared values, for things that catch the light
 * All of it holds still when the system's Reduce Motion setting is on.
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import Animated, {
  Easing, cancelAnimation, useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming, type SharedValue,
} from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';
import { DeviceMotion } from 'expo-sensors';
import { colors } from '@/theme';

const ARect = Animated.createAnimatedComponent(Rect);
const APath = Animated.createAnimatedComponent(Path);
const DRUM = Array.from({ length: 20 }, (_, i) => String(i % 10));
const settle = Easing.bezier(0.16, 0.84, 0.22, 1);

/* ---------- FlapNumber ---------- */

function DigitDrum({ digit, order, h, style }: { digit: number; order: number; h: number; style: StyleProp<TextStyle> }) {
  const reduced = useReducedMotion();
  const pos = useSharedValue(0);
  const spin = useSharedValue(0);
  useEffect(() => {
    if (reduced) { pos.value = digit; return; }
    const from = pos.value % 10;
    // always roll forward and always at least one full slat, so even an unchanged neighbour "ticks" when the value lands
    const target = digit + 10;
    const dist = target - from;
    const duration = 520 + dist * 34 + order * 55;
    spin.value = 0;
    spin.value = withDelay(order * 45, withTiming(1, { duration, easing: Easing.inOut(Easing.quad) }));
    pos.value = from;
    pos.value = withDelay(order * 45, withTiming(target, { duration, easing: settle }, (done) => { if (done) pos.value = digit; }));
  }, [digit, order, reduced, pos, spin]);

  const drum = useAnimatedStyle(() => ({
    transform: [
      { translateY: -pos.value * h },
      // the slats stretch while they are travelling fast, then snap square when they land
      { scaleY: 1 + Math.sin(spin.value * Math.PI) * 0.18 },
    ],
  }));
  return (
    <View style={{ height: h, overflow: 'hidden' }}>
      <Animated.View style={drum}>
        {DRUM.map((d, i) => <Text key={i} style={[style, { height: h, lineHeight: h }]}>{d}</Text>)}
      </Animated.View>
    </View>
  );
}

/** Renders a formatted number where every digit is its own rolling drum. Separators and symbols stay put. */
export function FlapNumber({ value, style, height, accessibilityLabel }: { value: string; style: StyleProp<TextStyle>; height: number; accessibilityLabel?: string }) {
  const chars = value.split('');
  return (
    <View style={styles.flapRow} accessible accessibilityLabel={accessibilityLabel ?? value}>
      {chars.map((c, i) => {
        const key = chars.length - i; // key from the right, so adding a thousands column does not reshuffle the rest
        return /\d/.test(c)
          ? <DigitDrum key={`d${key}`} digit={Number(c)} order={i} h={height} style={style} />
          : <Text key={`s${key}`} style={[style, { height, lineHeight: height }]}>{c}</Text>;
      })}
    </View>
  );
}

/* ---------- RailLoader ---------- */

/** A track drawn as a rounded rectangle with lit segments running laps around it. */
export function RailLoader({ width, height, r = 14, stroke = 3, color = colors.gold, track = colors.line, trains = 1, lap = 1600, length = 0.18, style }: {
  width: number; height: number; r?: number; stroke?: number; color?: string; track?: string; trains?: number; lap?: number; length?: number; style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  const w = width - stroke, h = height - stroke, rr = Math.min(r, w / 2, h / 2);
  const perimeter = 2 * (w + h) - 8 * rr + 2 * Math.PI * rr;
  const gap = perimeter / trains;
  const seg = gap * length * trains;
  const off = useSharedValue(0);
  useEffect(() => {
    if (reduced) return;
    off.value = 0;
    off.value = withRepeat(withTiming(-gap, { duration: lap / trains, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(off);
  }, [gap, lap, trains, reduced, off]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: off.value }));
  return (
    <View style={[{ width, height }, style]} pointerEvents="none">
      <Svg width={width} height={height}>
        <Rect x={stroke / 2} y={stroke / 2} width={w} height={h} rx={rr} stroke={track} strokeWidth={stroke} fill="none" />
        <ARect x={stroke / 2} y={stroke / 2} width={w} height={h} rx={rr} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round"
          strokeDasharray={[seg, gap - seg]} animatedProps={props} />
      </Svg>
    </View>
  );
}

/** Round version: a circular track, for inline "working on it" states. */
export function RailSpinner({ size = 44, color = colors.gold }: { size?: number; color?: string }) {
  return <RailLoader width={size} height={size} r={size / 2} stroke={3} color={color} trains={2} lap={1500} length={0.22} />;
}

/* ---------- Rise ---------- */

/** Children lift out from behind an invisible mask line, slightly cocked, then square up. */
export function Rise({ children, delay = 0, style }: { children: ReactNode; delay?: number; style?: StyleProp<ViewStyle> }) {
  const reduced = useReducedMotion();
  const [h, setH] = useState(0);
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!h || reduced) return;
    p.value = withDelay(delay, withTiming(1, { duration: 760, easing: Easing.bezier(0.2, 0.9, 0.1, 1) }));
  }, [h, delay, reduced, p]);
  const inner = useAnimatedStyle(() => ({
    opacity: h ? 1 : 0,
    transform: [{ translateY: (1 - p.value) * (h + 6) }, { rotateZ: `${(1 - p.value) * 4}deg` }],
  }));
  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      <Animated.View onLayout={(e) => setH(e.nativeEvent.layout.height)} style={[{ transformOrigin: 'left bottom' }, inner]}>{children}</Animated.View>
    </View>
  );
}

/* ---------- DrawCheck ---------- */

const CHECK_LEN = 18;
/** A check mark drawn with a pen stroke. */
export function DrawCheck({ size = 24, color = colors.onGold, on = true, delay = 0, stroke = 2.6 }: { size?: number; color?: string; on?: boolean; delay?: number; stroke?: number }) {
  const reduced = useReducedMotion();
  const p = useSharedValue(on ? (reduced ? 1 : 0) : 0);
  useEffect(() => {
    p.value = on ? (reduced ? 1 : withDelay(delay, withTiming(1, { duration: 420, easing: Easing.bezier(0.6, 0, 0.2, 1) }))) : withTiming(0, { duration: 160 });
  }, [on, delay, reduced, p]);
  const props = useAnimatedProps(() => ({ strokeDashoffset: CHECK_LEN * (1 - p.value) }));
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <APath d="M5.5 12.6 L10 17 L18.5 7.5" stroke={color} strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" fill="none" strokeDasharray={[CHECK_LEN, CHECK_LEN]} animatedProps={props} />
    </Svg>
  );
}

/* ---------- useTilt ---------- */

const clamp = (v: number) => Math.max(-1, Math.min(1, v));
/** Phone tilt mapped to -1..1 on each axis, re-centred to however the phone is being held. */
export function useTilt(): { x: SharedValue<number>; y: SharedValue<number> } {
  const reduced = useReducedMotion();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  useEffect(() => {
    if (reduced || Platform.OS === 'web') return;
    let sub: { remove(): void } | undefined;
    let cancelled = false;
    (async () => {
      const ok = await DeviceMotion.isAvailableAsync().catch(() => false);
      if (!ok || cancelled) return;
      DeviceMotion.setUpdateInterval(40);
      let base: { b: number; g: number } | null = null;
      sub = DeviceMotion.addListener(({ rotation }) => {
        if (!rotation) return;
        if (!base) base = { b: rotation.beta, g: rotation.gamma };
        base.b += (rotation.beta - base.b) * 0.02;
        base.g += (rotation.gamma - base.g) * 0.02;
        x.value = withTiming(clamp((rotation.gamma - base.g) / 0.35), { duration: 160 });
        y.value = withTiming(clamp((rotation.beta - base.b) / 0.35), { duration: 160 });
      });
    })();
    return () => { cancelled = true; sub?.remove(); };
  }, [reduced, x, y]);
  return { x, y };
}

const styles = StyleSheet.create({ flapRow: { flexDirection: 'row', alignItems: 'flex-start' } });
