import { useEffect, type ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import type { Tabs } from 'expo-router';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowDataTransferHorizontalIcon, Home11Icon, Settings02Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { colors, font } from '@/theme';
import { select } from '@/lib/haptics';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const PAD = 5;
const ICONS = { home: Home11Icon, p2p: ArrowDataTransferHorizontalIcon, settings: Settings02Icon } as const;

/* A floating rail with a gold carriage that inches between stops: the leading edge leaves first and the trailing
   edge catches up, so the carriage stretches out mid-move and contracts when it arrives. */
export function TabBar({ state, emitter, navigateToTab, descriptors }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  // each stop is as wide as fits: 116 on a big phone, narrower when there are more stops than room
  const { width } = useWindowDimensions();
  const ITEM = Math.min(116, Math.floor((width - 32 - PAD * 2) / Math.max(1, state.routes.length)));
  const L = useSharedValue(state.index * ITEM);
  const R = useSharedValue(state.index * ITEM + ITEM);
  useEffect(() => {
    const l = state.index * ITEM, r = l + ITEM;
    const lead = { duration: reduced ? 0 : 260, easing: Easing.bezier(0.5, 0, 0.2, 1) };
    const trail = { duration: reduced ? 0 : 420, easing: Easing.bezier(0.6, 0, 0.1, 1) };
    if (l > L.value) { R.value = withTiming(r, lead); L.value = withDelay(reduced ? 0 : 90, withTiming(l, trail)); }
    else { L.value = withTiming(l, lead); R.value = withDelay(reduced ? 0 : 90, withTiming(r, trail)); }
  }, [state.index, reduced, L, R, ITEM]);
  const car = useAnimatedStyle(() => ({ left: PAD + L.value, width: R.value - L.value }));

  return (
    <View style={[styles.wrap, { paddingBottom: Math.max(insets.bottom - 6, 10) }]} pointerEvents="box-none">
      <View style={styles.bar}>
        <Animated.View style={[styles.car, car]} />
        {state.routes.map((route, i) => {
          const on = state.index === i;
          const label = (descriptors[route.key]?.options.title ?? route.name) as string;
          const icon = ICONS[route.name as keyof typeof ICONS] ?? Home11Icon;
          return (
            <Pressable key={route.key} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={label}
              onPress={() => {
                const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
                if (!on && !e.defaultPrevented) { select(); navigateToTab(route.key); }
              }}
              style={[styles.item, { width: ITEM }]}>
              <Icon icon={icon} size={20} color={on ? colors.onGold : colors.mute} strokeWidth={on ? 2 : 1.7} />
              <Text style={[styles.label, { color: on ? colors.onGold : colors.mute }]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center' },
  bar: { flexDirection: 'row', padding: PAD, borderRadius: 30, backgroundColor: 'rgba(24,22,18,0.96)', borderWidth: 1, borderColor: colors.line,
    shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 20, shadowOffset: { width: 0, height: 10 } },
  car: { position: 'absolute', top: PAD, bottom: PAD, borderRadius: 25, backgroundColor: colors.gold },
  item: { height: 50, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  label: { fontSize: 14, fontFamily: font.semibold },
});
