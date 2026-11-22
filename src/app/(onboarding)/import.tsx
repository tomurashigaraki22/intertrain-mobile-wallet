import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ClipboardPasteIcon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/Header';
import { Button } from '@/components/Button';
import { colors, font, radius, type } from '@/theme';
import { cleanPhrase, isValidMnemonic } from '@/lib/wallet/core';
import { useSession } from '@/lib/wallet/session';

let clip: { getStringAsync(): Promise<string> } | null = null;
try { clip = require('expo-clipboard'); } catch { clip = null; }

/* Open a wallet you already have from its 12 or 24-word secret phrase (the web wallet's phrases work here too). */
export default function Import() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { setPending } = useSession();
  const [text, setText] = useState('');
  const [touched, setTouched] = useState(false);
  const phrase = cleanPhrase(text);
  const count = phrase ? phrase.split(' ').length : 0;
  const sizeOk = count === 12 || count === 24;
  const valid = sizeOk && isValidMnemonic(phrase);
  const err = touched && count > 0 && (!sizeOk ? `A secret phrase has 12 or 24 words. This has ${count}.` : !valid ? "These words don't form a valid secret phrase. Check the spelling and order." : null);

  return (
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title="Import wallet" onBack={() => router.back()} />
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <Text style={styles.label}>Secret phrase</Text>
        <View style={[styles.box, !!err && { borderColor: colors.down }]}>
          <TextInput value={text} onChangeText={setText} onBlur={() => setTouched(true)} multiline placeholder="Enter your 12 or 24 words, separated by spaces" placeholderTextColor={colors.faint}
            autoCapitalize="none" autoCorrect={false} autoComplete="off" spellCheck={false} textContentType="none" importantForAutofill="no" style={styles.input} accessibilityLabel="Secret phrase" />
          <View style={styles.row}>
            <Text style={styles.count}>{count ? `${count} words` : ' '}</Text>
            {clip && (
              <Pressable onPress={async () => { const t = await clip!.getStringAsync().catch(() => ''); if (t) { setText(t); setTouched(true); } }} hitSlop={8} style={styles.paste} accessibilityRole="button">
                <Icon icon={ClipboardPasteIcon} size={16} color={colors.gold} /><Text style={styles.pasteText}>Paste</Text>
              </Pressable>
            )}
          </View>
        </View>
        {err ? <Text style={styles.err}>{err}</Text> : <Text style={styles.hint}>Your phrase never leaves this phone. It's checked here and stored only in this device's secure storage.</Text>}
      </ScrollView>
      <View style={[styles.foot, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <Button label="Import" disabled={!valid} onPress={() => { setPending(phrase, 'import'); router.push('/passcode'); }} />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 20, paddingTop: 12, gap: 10 },
  label: { ...type.eyebrow, marginLeft: 4 },
  box: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: colors.line },
  input: { minHeight: 140, color: colors.ink, fontSize: 16, lineHeight: 25, fontFamily: font.mono, textAlignVertical: 'top' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 },
  count: { ...type.eyebrow },
  paste: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: colors.goldSoft },
  pasteText: { color: colors.gold, fontFamily: font.semibold, fontSize: 14 },
  err: { ...type.footnote, color: colors.down, marginLeft: 4 },
  hint: { ...type.footnote, marginLeft: 4 },
  foot: { paddingHorizontal: 22, paddingTop: 10 },
});
