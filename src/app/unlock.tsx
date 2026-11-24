import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { TiltMark } from '@/components/TiltMark';
import { Rise, RailSpinner } from '@/components/motion';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PinPad } from '@/components/PinPad';
import { colors, font, type } from '@/theme';
import { success } from '@/lib/haptics';
import { bioIcon, biometricKind, confirmWithBiometrics, type Bio } from '@/lib/biometrics';
import { checkPin } from '@/lib/wallet/storage';
import { useSession } from '@/lib/wallet/session';

/* Passcode or Face ID to open the wallet. Wrong guesses slow down; the wallet is never wiped automatically. */
export default function Unlock() {
  const insets = useSafeAreaInsets();
  const { open, biometrics, reset } = useSession();
  const [value, setValue] = useState('');
  const [shake, setShake] = useState(0);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [bio, setBio] = useState<Bio | null>(null);
  const tried = useRef(false);

  const tryBio = useCallback(async () => {
    if (!bio?.available || !biometrics) return;
    if (await confirmWithBiometrics('Unlock Kash Wallet')) { setBusy(true); success(); await open(); }
  }, [bio, biometrics, open]);

  useEffect(() => { biometricKind().then(setBio); }, []);
  useEffect(() => { if (bio && !tried.current) { tried.current = true; tryBio(); } }, [bio, tryBio]);

  useEffect(() => {
    if (value.length !== 6) return;
    (async () => {
      setBusy(true);
      await new Promise((r) => setTimeout(r, 20));
      const r = await checkPin(value);
      if (r.ok) { success(); await open(); return; }
      setBusy(false); setValue(''); setShake((s) => s + 1);
      setMsg(r.waitSeconds ? `Too many tries. Wait ${r.waitSeconds}s and try again.` : 'Wrong passcode');
    })();
  }, [value, open]);

  const forgot = () => Alert.alert('Forgot your passcode?', 'You can remove this wallet from the phone and import it again with your 24-word secret phrase. Without the phrase your funds cannot be recovered.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove wallet', style: 'destructive', onPress: () => reset() },
  ]);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + 16, paddingBottom: Math.max(insets.bottom, 20) }]}>
      <View style={styles.top}>
        <TiltMark size={58} />
        <Rise delay={200}><Text style={[type.title2, { marginTop: 2 }]}>Welcome back</Text></Rise>
        <View style={styles.status}>
          {busy && <RailSpinner size={16} />}
          <Text style={[type.sub, { color: msg ? colors.down : colors.mute }]}>{busy ? 'Opening your wallet…' : msg || 'Enter your passcode'}</Text>
        </View>
      </View>
      <PinPad value={value} onChange={setValue} shake={shake} disabled={busy} onBiometric={bio?.available && biometrics ? tryBio : undefined} biometricIcon={bioIcon(bio)} />
      <Pressable onPress={forgot} hitSlop={10} style={{ alignSelf: 'center', marginTop: 18 }} accessibilityRole="button"><Text style={[type.footnote, { color: colors.mute, fontFamily: font.medium }]}>Forgot passcode?</Text></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, justifyContent: 'space-between' },
  top: { alignItems: 'center' },
  status: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, minHeight: 20 },
});
