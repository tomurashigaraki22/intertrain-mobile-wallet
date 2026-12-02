import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowDataTransferHorizontalIcon, Home11Icon, Invoice01Icon, Settings02Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { colors, font } from '@/theme';
import { select } from '@/lib/haptics';

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const ICONS = { home: Home11Icon, bills: Invoice01Icon, p2p: ArrowDataTransferHorizontalIcon, settings: Settings02Icon } as const;

/* WorldStreet bottom nav: a fixed bar on the elevated surface with a hairline on top, padded for the home
   indicator. Each stop is an icon over its label; the current one is white with a gold icon. */
export function TabBar({ state, emitter, navigateToTab, descriptors }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, 8) }]}>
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
            style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surface2 }]}>
            <Icon icon={icon} size={22} color={on ? colors.goldHi : colors.mute} strokeWidth={1.7} />
            <Text style={[styles.label, { color: on ? colors.ink : colors.mute }]}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', paddingTop: 8, paddingHorizontal: 8,
    backgroundColor: colors.elevated, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.lineSoft },
  item: { flex: 1, minHeight: 50, alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 12, paddingVertical: 6 },
  label: { fontSize: 11, fontFamily: font.regular },
});
