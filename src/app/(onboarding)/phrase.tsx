import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Alert02Icon, Copy01Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/Header';
import { Button } from '@/components/Button';
import { PhraseGrid } from '@/components/PhraseGrid';
import { colors, radius, type } from '@/theme';
import { copy } from '@/lib/clipboard';
import { useSession } from '@/lib/wallet/session';

/* The 24 words, hidden until tapped, then a check that they were written down. */
export default function Phrase() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { pending } = useSession();
  const [shown, setShown] = useState(false);
  const words = pending.phrase?.split(' ') ?? [];

  const doCopy = () => Alert.alert('Copy secret phrase?', 'Other apps on this phone may be able to read the clipboard. Writing it on paper is safer.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Copy anyway', style: 'destructive', onPress: () => { copy(pending.phrase ?? ''); } },
  ]);

  return (
    <View style={styles.screen}>
      <Header title="Secret phrase" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body}>
        <Text style={styles.lead}>Write these 24 words down in order and keep them somewhere safe and offline.</Text>
        <PhraseGrid words={words} hidden={!shown} onReveal={() => setShown(true)} />
        {shown && (
          <Pressable onPress={doCopy} style={styles.copy} accessibilityRole="button">
            <Icon icon={Copy01Icon} size={18} color={colors.gold} />
            <Text style={styles.copyText}>Copy to clipboard</Text>
          </Pressable>
        )}
        <View style={styles.warn}>
          <Icon icon={Alert02Icon} size={20} color={colors.down} />
          <Text style={styles.warnText}>Never share these words. Anyone with them can take everything in this wallet. WorldStreet will never ask for them.</Text>
        </View>
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Button label="I've written it down" disabled={!shown} onPress={() => router.push('/verify')} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 20, gap: 16, paddingBottom: 24 },
  lead: { ...type.callout, color: colors.mute, textAlign: 'center', paddingHorizontal: 8 },
  copy: { flexDirection: 'row', gap: 8, alignSelf: 'center', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 16 },
  copyText: { ...type.headline, color: colors.gold, fontSize: 15 },
  warn: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: radius.md, backgroundColor: colors.downSoft, borderWidth: 1, borderColor: 'rgba(239,68,68,0.2)' },
  warnText: { ...type.footnote, color: colors.ink2, flex: 1 },
  foot: { paddingHorizontal: 22, paddingTop: 10 },
});
