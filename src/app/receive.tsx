import { useEffect, useState } from 'react';
import { Pressable, Share, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Copy01Icon, InformationCircleIcon, Share08Icon, Tick02Icon } from '@hugeicons/core-free-icons';
import { Icon, type IconSvgElement } from '@/components/Icon';
import { Header } from '@/components/Header';
import { QR } from '@/components/QR';
import { Kesp } from '@/components/Kesp';
import { Rise } from '@/components/motion';
import { colors, font, radius, type } from '@/theme';
import { success, tap } from '@/lib/haptics';
import { copy } from '@/lib/clipboard';
import { NAMES_API } from '@/lib/wallet/core';
import { useSession } from '@/lib/wallet/session';

/* Receive: the address QR is "printed" onto a pass, with the address set in mono in two even lines. */
export default function Receive() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { wallet } = useSession();
  const [copied, setCopied] = useState(false);
  const [username, setUsername] = useState<string | null>(null);
  useEffect(() => {
    if (!wallet) return;
    fetch(`${NAMES_API}/by-address/${wallet.address}`).then((r) => (r.ok ? r.json() : null)).then((d) => setUsername(d?.name ?? null)).catch(() => {});
  }, [wallet]);
  if (!wallet) return <View style={styles.screen} />;

  const doCopy = async () => { tap(); const r = await copy(wallet.address); if (r === 'copied') { success(); setCopied(true); setTimeout(() => setCopied(false), 1500); } };
  const half = Math.ceil(wallet.address.length / 2);

  return (
    <View style={[styles.screen, { paddingBottom: Math.max(insets.bottom, 16) }]}>
      <Header title="Receive" onBack={() => router.back()} icon="close" inset={false} />
      <View style={styles.body}>
        <Rise><View style={styles.titleRow}><Text style={type.title2}>Your </Text><Kesp size={22} weight="600" /><Text style={type.title2}> address</Text></View></Rise>
        <View style={styles.card}>
          <QR value={wallet.address} size={230} />
          {username && <Text style={styles.user}>@{username}</Text>}
          <Text style={styles.addr} selectable>{`${wallet.address.slice(0, half)}\n${wallet.address.slice(half)}`}</Text>
        </View>
        <View style={styles.note}><Icon icon={InformationCircleIcon} size={18} color={colors.gold} /><Text style={styles.noteText}>Only send assets on the Intertrain network to this address.</Text></View>
      </View>
      <View style={styles.actions}>
        <Action icon={copied ? Tick02Icon : Copy01Icon} tint={copied ? colors.up : colors.ink} label={copied ? 'Copied' : 'Copy'} onPress={doCopy} />
        <Action icon={Share08Icon} label="Share" onPress={() => { tap(); Share.share({ message: wallet.address }); }} />
      </View>
    </View>
  );
}

function Action({ icon, label, onPress, tint = colors.ink }: { icon: IconSvgElement; label: string; onPress: () => void; tint?: string }) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.action, pressed && { backgroundColor: colors.surface3 }]} accessibilityRole="button" accessibilityLabel={label}>
      <Icon icon={icon} size={20} color={tint} /><Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1, alignItems: 'center', paddingHorizontal: 20, paddingTop: 8, gap: 18 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start' },
  card: { width: '100%', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.xl, padding: 22, gap: 16, borderWidth: 1, borderColor: colors.line },
  user: { color: colors.gold, fontSize: 18, fontFamily: font.bold },
  addr: { color: colors.ink, fontSize: 14, textAlign: 'center', lineHeight: 22, fontFamily: font.mono, letterSpacing: 0.4 },
  note: { flexDirection: 'row', gap: 8, alignItems: 'center', paddingHorizontal: 8 },
  noteText: { ...type.footnote, flex: 1 },
  actions: { flexDirection: 'row', gap: 12, paddingHorizontal: 20 },
  action: { flex: 1, height: 56, flexDirection: 'row', gap: 10, borderRadius: radius.pill, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.lineSoft },
  actionLabel: { color: colors.ink, fontSize: 16, fontFamily: font.semibold },
});
