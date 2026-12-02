import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStoreUpdate } from 'worldstreet-store-updater';
import { Button } from '@/components/Button';
import { colors, font, radius, type } from '@/theme';
import { tap } from '@/lib/haptics';
import { updater } from '@/lib/updater';

/* A new APK on the WorldStreet Store: a card over the app offering it. A mandatory update covers the app instead. */
export function UpdateBanner() {
  if (Platform.OS !== 'android') return null;
  return <Banner />;
}

function Banner() {
  const insets = useSafeAreaInsets();
  const { check, progress, install, dismiss, dismissed, error } = useStoreUpdate(updater);
  if (!check?.updateAvailable || !check.latest || (dismissed && !check.mandatory)) return null;
  const v = check.latest.versionName ?? `build ${check.latest.versionCode}`;
  const mb = (check.latest.sizeBytes / 1_048_576).toFixed(1);
  const downloading = progress !== null;
  const notes = check.latest.notesMd.replace(/[#*_`>]/g, '').trim().split('\n').filter(Boolean).slice(0, 4).join('\n');

  const body = (
    <View style={[styles.card, check.mandatory && styles.cardFull]}>
      <Text style={type.eyebrow}>{check.mandatory ? 'Update required' : 'Update available'}</Text>
      <Text style={styles.title}>Kash Wallet {v}</Text>
      {!!notes && <Text style={[type.footnote, { color: colors.ink }]} numberOfLines={4}>{notes}</Text>}
      {check.mandatory && <Text style={type.footnote}>This version is no longer supported. Update to keep using your wallet. Your wallet and funds stay as they are.</Text>}
      {downloading && (
        <View style={styles.bar} accessibilityLabel={`Downloading, ${Math.round((progress ?? 0) * 100)} percent`}>
          <View style={[styles.fill, { width: `${Math.round((progress ?? 0) * 100)}%` }]} />
        </View>
      )}
      {!!error && <Text style={[type.footnote, { color: colors.down }]}>{error}</Text>}
      <Button label={downloading ? `Downloading… ${Math.round((progress ?? 0) * 100)}%` : `Update · ${mb} MB`} loading={downloading} onPress={() => { void install(); }} />
      {!check.mandatory && !downloading && (
        <Pressable onPress={() => { tap(); dismiss(); }} accessibilityRole="button" style={styles.later}><Text style={styles.laterText}>Later</Text></Pressable>
      )}
    </View>
  );

  if (check.mandatory) return <View style={[StyleSheet.absoluteFill, styles.cover, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }]}>{body}</View>;
  return <View pointerEvents="box-none" style={[styles.float, { bottom: insets.bottom + 96 }]}>{body}</View>;
}

const styles = StyleSheet.create({
  float: { position: 'absolute', left: 14, right: 14 },
  cover: { backgroundColor: 'rgba(12,10,9,0.96)', justifyContent: 'center', paddingHorizontal: 20 },
  card: { gap: 10, padding: 18, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.goldLine, shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  cardFull: { shadowOpacity: 0, elevation: 0 },
  title: { color: colors.ink, fontFamily: font.semibold, fontSize: 19 },
  bar: { height: 6, borderRadius: 3, backgroundColor: colors.surface3, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: colors.gold },
  later: { alignSelf: 'center', paddingVertical: 6, paddingHorizontal: 14 },
  laterText: { color: colors.mute, fontFamily: font.medium, fontSize: 14 },
});
