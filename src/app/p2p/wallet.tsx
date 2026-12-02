import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/Header';
import { Button } from '@/components/Button';
import { Label, SafeNote } from '@/components/P2PParts';
import { colors, font, radius, type } from '@/theme';
import { success } from '@/lib/haptics';
import { useSession } from '@/lib/wallet/session';
import { getMe, isEspeesWallet, saveEspeesWallet } from '@/lib/p2p';

/* The Espees wallet that bought Espees land in, and refunds come back to. Typed twice, since a wrong one can't be undone. */
export default function EspeesWalletScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { wallet } = useSession();
  const [current, setCurrent] = useState<string | undefined>();
  const [addr, setAddr] = useState(''); const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');

  useEffect(() => {
    if (wallet) getMe(wallet).then((m) => { const w = m.profile.espeesWallet; if (w) { setCurrent(w); setAddr(w); } }).catch(() => {});
  }, [wallet]);

  if (!wallet) return <View style={styles.screen} />;
  const clean = addr.trim();
  const changed = clean !== current;
  const ok = isEspeesWallet(clean) && (!changed || again.trim() === clean) && changed;
  const save = async () => {
    setBusy(true); setErr('');
    try { await saveEspeesWallet(wallet, clean); success(); router.back(); }
    catch (e) { setErr(e instanceof Error ? e.message : 'That did not save.'); setBusy(false); }
  };
  const field = { autoCapitalize: 'none' as const, autoCorrect: false, spellCheck: false, placeholderTextColor: colors.faint, style: styles.text };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title="Espees wallet" onBack={() => router.back()} icon="close" inset={false} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={type.sub}>Espees you buy land here, and anything refunded to you comes back here. Copy it from your Espees app.</Text>
        <View><Label>Espees wallet address</Label><TextInput {...field} value={addr} onChangeText={(v) => setAddr(v.replace(/\s/g, ''))} placeholder="Paste your wallet address" accessibilityLabel="Espees wallet address" /></View>
        {!!clean && changed && (
          <View>
            <Label>Type it again</Label>
            <TextInput {...field} value={again} onChangeText={(v) => setAgain(v.replace(/\s/g, ''))} placeholder="To make sure it's right" accessibilityLabel="Confirm Espees wallet address" />
            {!!again && again.trim() !== clean && <Text style={styles.err}>The two addresses don't match.</Text>}
          </View>
        )}
        <SafeNote>Espees sent to a wrong address can't be recovered, so check every character.</SafeNote>
        {!!err && <Text style={styles.err}>{err}</Text>}
      </ScrollView>
      <View style={{ paddingHorizontal: 22, paddingBottom: Math.max(insets.bottom, 16) }}><Button label={current && !changed ? 'Saved' : 'Save wallet'} disabled={!ok} loading={busy} onPress={save} /></View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 20, paddingTop: 8, gap: 18, flexGrow: 1 },
  text: { color: colors.ink, fontFamily: font.code, fontSize: 15, paddingHorizontal: 16, paddingVertical: 15, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  err: { ...type.footnote, color: colors.down, marginTop: 8 },
});
