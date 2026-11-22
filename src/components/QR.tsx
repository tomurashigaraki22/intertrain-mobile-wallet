import { memo, useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import qrcode from 'qrcode-generator';
import { colors } from '@/theme';

/* A QR code drawn with plain views (no extra native code). Black on white with a quiet zone so every scanner reads it.
   It is "printed" onto the card: a gold print head runs down the code and lays the rows as it goes. */
export const QR = memo(function QR({ value, size = 220 }: { value: string; size?: number }) {
  const reduced = useReducedMotion();
  const q = qrcode(0, 'M');
  q.addData(value);
  q.make();
  const n = q.getModuleCount();
  const cell = Math.floor(size / (n + 4));
  const pad = cell * 2;
  const total = cell * n + pad * 2;
  const p = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (reduced) return;
    p.value = 0;
    p.value = withDelay(250, withTiming(1, { duration: 1300, easing: Easing.bezier(0.45, 0, 0.25, 1) }));
  }, [value, reduced, p]);
  const mask = useAnimatedStyle(() => ({ height: p.value * total }));
  const head = useAnimatedStyle(() => ({ transform: [{ translateY: p.value * total - 2 }], opacity: p.value > 0.995 ? 0 : 1 }));

  const rows = [];
  for (let r = 0; r < n; r++) {
    const cells = [];
    for (let c = 0; c < n; c++) cells.push(<View key={c} style={{ width: cell, height: cell, backgroundColor: q.isDark(r, c) ? '#000' : '#fff' }} />);
    rows.push(<View key={r} style={{ flexDirection: 'row' }}>{cells}</View>);
  }
  return (
    <View accessible accessibilityLabel="QR code of your address" style={{ width: total, height: total, borderRadius: 18, backgroundColor: colors.surface2, overflow: 'hidden' }}>
      <Animated.View style={[{ overflow: 'hidden', width: total }, mask]}>
        <View style={{ padding: pad, backgroundColor: '#fff', width: total, height: total }}>{rows}</View>
      </Animated.View>
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: -4, right: -4, top: 0, height: 4, borderRadius: 2, backgroundColor: colors.gold, shadowColor: colors.gold, shadowOpacity: 0.9, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } }, head]} />
    </View>
  );
});
