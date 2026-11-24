import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Icon } from '@/components/Icon';
import { RailSpinner, Rise } from '@/components/motion';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/Header';
import { PinPad } from '@/components/PinPad';
import { Button } from '@/components/Button';
import { colors, type } from '@/theme';
import { success } from '@/lib/haptics';
import { bioIcon, biometricKind, confirmWithBiometrics, type Bio } from '@/lib/biometrics';
import { useSession } from '@/lib/wallet/session';

/* Choose a 6-digit passcode, confirm it, offer Face ID / fingerprint, then save the wallet. */
export default function Passcode() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { finish, pending } = useSession();
  const [stage, setStage] = useState<'set' | 'confirm' | 'bio' | 'saving'>('set');
  const [first, setFirst] = useState('');
  const [value, setValue] = useState('');
  const [shake, setShake] = useState(0);
  const [err, setErr] = useState('');
  const [bio, setBio] = useState<Bio | null>(null);
  useEffect(() => { biometricKind().then(setBio); }, []);

  const save = async (useBio: boolean) => {
    setStage('saving');
    try { await finish(first, useBio); success(); router.replace('/home'); }
    catch (e) { setErr(e instanceof Error ? e.message : 'Could not save the wallet.'); setStage('set'); setFirst(''); setValue(''); }
  };

  useEffect(() => {
    if (value.length !== 6) return;
    if (stage === 'set') { setFirst(value); setValue(''); setStage('confirm'); setErr(''); return; }
    if (stage === 'confirm') {
      if (value !== first) { setShake((s) => s + 1); setErr("Passcodes didn't match. Try again."); setValue(''); setFirst(''); setStage('set'); return; }
      if (bio?.available) setStage('bio'); else save(false);
    }
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!pending.phrase) return (
    <View style={[styles.screen, styles.center]}><Text style={type.body}>Start again from the welcome screen.</Text></View>
  );

  if (stage === 'saving') return (
    <View style={[styles.screen, styles.center]}><RailSpinner size={48} /><Text style={[type.sub, { marginTop: 16 }]}>Securing your wallet…</Text></View>
  );

  if (stage === 'bio' && bio) return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <Header />
      <View style={[styles.center, { flex: 1, paddingHorizontal: 28 }]}>
        <View style={styles.bioIcon}><Icon icon={bioIcon(bio)} size={44} color={colors.gold} /></View>
        <Text style={[type.title, { textAlign: 'center', marginTop: 22 }]}>Unlock with {bio.label}?</Text>
        <Text style={[type.callout, { color: colors.mute, textAlign: 'center', marginTop: 10 }]}>Open your wallet and approve sends with a glance. Your passcode always works too.</Text>
      </View>
      <View style={{ paddingHorizontal: 22, gap: 12 }}>
        <Button label={`Enable ${bio.label}`} onPress={async () => { const ok = await confirmWithBiometrics(`Enable ${bio.label} for Kash Wallet`); save(ok); }} />
        <Button label="Not now" variant="secondary" onPress={() => save(false)} />
      </View>
    </View>
  );

  return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 24) }]}>
      <Header onBack={() => router.back()} />
      <View style={styles.top}>
        <Rise key={stage}><Text style={type.title2}>{stage === 'set' ? 'Create passcode' : 'Confirm passcode'}</Text></Rise>
        <Text style={[type.sub, { textAlign: 'center', marginTop: 8 }]}>{err || (stage === 'set' ? 'You need it to open the app and approve sends.' : 'Enter the same 6 digits again.')}</Text>
      </View>
      <PinPad value={value} onChange={setValue} shake={shake} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  center: { alignItems: 'center', justifyContent: 'center' },
  top: { alignItems: 'center', paddingHorizontal: 28, marginTop: 24, marginBottom: 44 },
  bioIcon: { width: 104, height: 104, borderRadius: 36, backgroundColor: colors.goldSoft, borderWidth: 1, borderColor: colors.goldLine, alignItems: 'center', justifyContent: 'center' },
});
