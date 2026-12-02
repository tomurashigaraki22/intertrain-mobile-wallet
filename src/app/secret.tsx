import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Alert02Icon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/Header';
import { PinPad } from '@/components/PinPad';
import { PhraseGrid } from '@/components/PhraseGrid';
import { colors, radius, type } from '@/theme';
import { confirmWithBiometrics } from '@/lib/biometrics';
import { checkPin, loadPhrase } from '@/lib/wallet/storage';
import { useSession } from '@/lib/wallet/session';

/* Show the secret phrase again, only after Face ID or the passcode. */
export default function Secret() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { biometrics } = useSession();
  const [words, setWords] = useState<string[] | null>(null);
  const [shown, setShown] = useState(false);
  const [pin, setPin] = useState(''); const [shake, setShake] = useState(0); const [err, setErr] = useState('');

  const unlock = async () => setWords(((await loadPhrase()) ?? '').split(' ').filter(Boolean));
  useEffect(() => { if (biometrics) confirmWithBiometrics('Show your secret phrase').then((ok) => { if (ok) unlock(); }); }, [biometrics]);
  useEffect(() => {
    if (pin.length !== 6) return;
    checkPin(pin).then((r) => { if (r.ok) unlock(); else { setShake((s) => s + 1); setPin(''); setErr(r.waitSeconds ? `Wait ${r.waitSeconds}s and try again.` : 'Wrong passcode'); } });
  }, [pin]);

  return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 20) }]}>
      <Header title="Secret phrase" onBack={() => router.back()} icon="close" inset={false} />
      {words ? (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, gap: 16, paddingBottom: 20 }}>
          <PhraseGrid words={words} hidden={!shown} onReveal={() => setShown(true)} />
          <View style={styles.warn}><Icon icon={Alert02Icon} size={20} color={colors.down} /><Text style={styles.warnText}>Never share these words or type them into a website. WorldStreet will never ask for them.</Text></View>
        </ScrollView>
      ) : (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <View style={{ alignItems: 'center', marginBottom: 40 }}><Text style={type.title2}>Enter passcode</Text><Text style={[type.sub, { marginTop: 8, color: err ? colors.down : colors.mute }]}>{err || 'To show your secret phrase'}</Text></View>
          <PinPad value={pin} onChange={setPin} shake={shake} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  warn: { flexDirection: 'row', gap: 12, padding: 14, borderRadius: radius.md, backgroundColor: colors.downSoft, borderWidth: 1, borderColor: 'rgba(239,68,68,0.2)' },
  warnText: { ...type.footnote, color: colors.ink2, flex: 1 },
});
