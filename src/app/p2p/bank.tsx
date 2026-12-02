import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Tick02Icon } from '@hugeicons/core-free-icons';
import { Header } from '@/components/Header';
import { Button } from '@/components/Button';
import { Icon } from '@/components/Icon';
import { Label, MoneyField } from '@/components/P2PParts';
import { colors, font, radius, type } from '@/theme';
import { success, tap } from '@/lib/haptics';
import { useSession } from '@/lib/wallet/session';
import { getBanks, getConfig, getMe, saveBank } from '@/lib/p2p';

/* The account buyers pay into when you sell. Shown only to the person you are trading with. */
export default function BankScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { wallet } = useSession();
  const [banks, setBanks] = useState<{ code: string; name: string }[] | null>(null);
  const [lookup, setLookup] = useState(false);
  const [q, setQ] = useState('');
  const [code, setCode] = useState(''); const [bankName, setBankName] = useState('');
  const [acct, setAcct] = useState(''); const [holder, setHolder] = useState('');
  const [busy, setBusy] = useState(false); const [err, setErr] = useState('');

  useEffect(() => {
    getBanks().then(setBanks);
    getConfig().then((c) => setLookup(!!c.bankLookup));
    if (wallet) getMe(wallet).then((m) => { const b = m.profile.bank; if (b) { setCode(b.bankCode ?? ''); setBankName(b.bankName); setAcct(b.accountNumber); setHolder(b.accountName); } }).catch(() => {});
  }, [wallet]);

  const list = banks?.length ? banks : null;
  const shown = useMemo(() => (list ?? []).filter((b) => b.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8), [list, q]);
  const needsName = !lookup || !list;
  const ok = (list ? !!code : bankName.trim().length > 1) && /^\d{10}$/.test(acct) && (!needsName || holder.trim().length > 2);
  if (!wallet) return <View style={styles.screen} />;

  const save = async () => {
    setBusy(true); setErr('');
    try {
      await saveBank(wallet, { bankCode: list ? code : undefined, bankName: list ? list.find((b) => b.code === code)?.name ?? bankName : bankName.trim(), accountNumber: acct, accountName: holder.trim() || undefined });
      success(); router.back();
    } catch (e) { setErr(e instanceof Error ? e.message : 'That did not go through.'); }
    setBusy(false);
  };

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title="Bank account" onBack={() => router.back()} icon="close" inset={false} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={type.sub}>Buyers pay you here when you sell. Only the person you are trading with sees it.</Text>
        <View>
          <Label>Bank</Label>
          {list ? (
            <>
              <MoneyField value={code ? list.find((b) => b.code === code)?.name ?? q : q} onChangeText={(v) => { setCode(''); setQ(v); }} placeholder="Search your bank" keyboardType="default" autoCorrect={false} accessibilityLabel="Bank" />
              {!code && q.length > 0 && (
                <View style={styles.pick}>
                  {shown.map((b, i) => (
                    <Pressable key={b.code} onPress={() => { tap(); setCode(b.code); setBankName(b.name); setQ(''); }} style={[styles.pickRow, i < shown.length - 1 && styles.divider]}>
                      <Text style={styles.pickText}>{b.name}</Text>
                    </Pressable>
                  ))}
                  {shown.length === 0 && <Text style={[type.footnote, { padding: 14 }]}>No bank matches “{q}”.</Text>}
                </View>
              )}
              {!!code && <View style={styles.chosen}><Icon icon={Tick02Icon} size={14} color={colors.up} /><Text style={type.footnote}>Selected</Text></View>}
            </>
          ) : <MoneyField value={bankName} onChangeText={setBankName} placeholder={banks === null ? 'Loading banks…' : 'Bank name'} keyboardType="default" accessibilityLabel="Bank name" />}
        </View>
        <View><Label>Account number</Label><MoneyField value={acct} onChangeText={(v) => setAcct(v.replace(/\D/g, '').slice(0, 10))} placeholder="10 digits" keyboardType="number-pad" accessibilityLabel="Account number" /></View>
        {needsName
          ? <View><Label>Account name</Label><TextInput value={holder} onChangeText={setHolder} placeholder="As your bank shows it" placeholderTextColor={colors.faint} style={styles.text} autoCapitalize="characters" /></View>
          : <Text style={type.footnote}>We look the name up with your bank, so buyers see exactly who they are paying.</Text>}
        {!!err && <Text style={styles.err}>{err}</Text>}
      </ScrollView>
      <View style={{ paddingHorizontal: 22, paddingBottom: Math.max(insets.bottom, 16) }}><Button label="Save account" disabled={!ok} loading={busy} onPress={save} /></View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 20, paddingTop: 8, gap: 18, flexGrow: 1 },
  pick: { marginTop: 8, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  pickRow: { paddingHorizontal: 16, paddingVertical: 14 },
  pickText: { color: colors.ink, fontFamily: font.medium, fontSize: 15 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  chosen: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, paddingHorizontal: 4 },
  text: { color: colors.ink, fontFamily: font.mono, fontVariant: ['tabular-nums'], fontSize: 16, paddingHorizontal: 16, paddingVertical: 15, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  err: { ...type.footnote, color: colors.down },
});
