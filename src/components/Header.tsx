import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ArrowLeft01Icon, Cancel01Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { colors, font } from '@/theme';
import { tap } from '@/lib/haptics';

/* Top bar: a round back or close key on the left, centred title, optional action on the right. */
export function Header({ title, onBack, right, icon = 'back', inset = true }: { title?: string; onBack?: () => void; right?: ReactNode; icon?: 'back' | 'close'; inset?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.bar, { paddingTop: inset ? insets.top + 6 : 12 }]}>
      <View style={styles.side}>
        {onBack && (
          <Pressable hitSlop={12} onPress={() => { tap(); onBack(); }} accessibilityRole="button" accessibilityLabel={icon === 'close' ? 'Close' : 'Back'}
            style={({ pressed }) => [styles.btn, pressed && { backgroundColor: colors.surface3 }]}>
            <Icon icon={icon === 'close' ? Cancel01Icon : ArrowLeft01Icon} size={20} />
          </Pressable>
        )}
      </View>
      <Text style={styles.title} numberOfLines={1} accessibilityRole="header">{title}</Text>
      <View style={[styles.side, { alignItems: 'flex-end' }]}>{right}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingBottom: 8 },
  side: { width: 56, justifyContent: 'center' },
  btn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.lineSoft },
  title: { flex: 1, textAlign: 'center', fontSize: 17, fontFamily: font.semibold, color: colors.ink, letterSpacing: -0.2 },
});
