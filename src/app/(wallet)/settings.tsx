import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Constants from 'expo-constants';
import { ArrowRight01Icon, HelpCircleIcon, Copy01Icon, Delete02Icon, Globe02Icon, InformationCircleIcon, Key01Icon, LinkSquare02Icon, SquareLock02Icon, Tick02Icon, Wallet01Icon } from '@hugeicons/core-free-icons';
import { Icon, type IconSvgElement } from '@/components/Icon';
import { Rise } from '@/components/motion';
import { colors, font, radius, type } from '@/theme';
import { tap } from '@/lib/haptics';
import { copy } from '@/lib/clipboard';
import { bioIcon, biometricKind, confirmWithBiometrics, type Bio } from '@/lib/biometrics';
import { setBiometrics } from '@/lib/wallet/storage';
import { EXPLORER, short } from '@/lib/wallet/core';
import { useSession } from '@/lib/wallet/session';

export default function Settings() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { wallet, name, biometrics, lock, reset } = useSession();
  const [bio, setBio] = useState<Bio | null>(null);
  const [bioOn, setBioOn] = useState(biometrics);
  const [copied, setCopied] = useState(false);
  useEffect(() => { biometricKind().then(setBio); }, []);

  const toggleBio = async (v: boolean) => {
    if (v && !(await confirmWithBiometrics(`Enable ${bio?.label ?? 'biometrics'}`))) return;
    setBioOn(v); await setBiometrics(v);
  };
  const remove = () => Alert.alert('Remove wallet from this phone?', 'Make sure your 24-word secret phrase is written down. Without it this wallet and its funds cannot be recovered.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => reset() },
  ]);
  const copyAddr = async () => { if (!wallet) return; const r = await copy(wallet.address); if (r === 'copied') { setCopied(true); setTimeout(() => setCopied(false), 1400); } };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: insets.bottom + 120, paddingHorizontal: 16, gap: 10 }}>
      <Rise><Text style={[type.hero, { paddingHorizontal: 4, marginBottom: 8 }]}>Settings</Text></Rise>
      <Group title="Wallet">
        <Item icon={Wallet01Icon} title={name} sub={wallet ? short(wallet.address, 12, 8) : ''} mono right={<Icon icon={copied ? Tick02Icon : Copy01Icon} size={18} color={copied ? colors.up : colors.mute} />} onPress={copyAddr} />
        <Item icon={Key01Icon} title="Secret phrase" sub="Show your 24 words" onPress={() => router.push('/secret')} last />
      </Group>
      <Group title="Security">
        {bio?.available && <Item icon={bioIcon(bio)} title={`Unlock with ${bio.label}`} right={<Switch value={bioOn} onValueChange={toggleBio} trackColor={{ true: colors.gold, false: colors.surface3 }} thumbColor="#fff" />} />}
        <Item icon={SquareLock02Icon} title="Lock now" onPress={lock} last />
      </Group>
      <Group title="Help">
        <Item icon={HelpCircleIcon} title="Questions & answers" sub="Secret phrase, sending, buying and more" onPress={() => router.push('/faq')} last />
      </Group>
      <Group title="About">
        <Item icon={Globe02Icon} title="Network" right={<Text style={styles.value}>Intertrain</Text>} />
        <Item icon={LinkSquare02Icon} title="Block explorer" onPress={() => Linking.openURL(EXPLORER)} />
        <Item icon={InformationCircleIcon} title="Version" right={<Text style={styles.value}>{Constants.expoConfig?.version ?? '1.0.0'}</Text>} last />
      </Group>
      <Group>
        <Item icon={Delete02Icon} title="Remove wallet" danger onPress={remove} last />
      </Group>
      <Text style={[type.eyebrow, { textAlign: 'center', color: colors.faint, marginTop: 10 }]}>Kash Wallet · by WorldStreet</Text>
    </ScrollView>
  );
}

function Group({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <View style={{ gap: 8, marginTop: 8 }}>
      {title && <Text style={[type.eyebrow, { marginLeft: 6 }]}>{title}</Text>}
      <View style={styles.group}>{children}</View>
    </View>
  );
}
function Item({ icon, title, sub, right, onPress, danger, last, mono }: { icon: IconSvgElement; title: string; sub?: string; right?: ReactNode; onPress?: () => void; danger?: boolean; last?: boolean; mono?: boolean }) {
  return (
    <Pressable onPress={onPress ? () => { tap(); onPress(); } : undefined} disabled={!onPress && !right} style={({ pressed }) => [styles.item, pressed && onPress && { backgroundColor: colors.surface2 }]} accessibilityRole={onPress ? 'button' : undefined}>
      <View style={[styles.icon, danger && { backgroundColor: colors.downSoft }]}><Icon icon={icon} size={19} color={danger ? colors.down : colors.ink} /></View>
      <View style={[styles.itemBody, !last && styles.divider]}>
        <View style={{ flex: 1 }}><Text style={[styles.title, danger && { color: colors.down }]}>{title}</Text>{!!sub && <Text style={[styles.sub, mono && { fontFamily: font.code, fontSize: 12 }]}>{sub}</Text>}</View>
        {right ?? (onPress && !danger ? <Icon icon={ArrowRight01Icon} size={18} color={colors.faint} /> : null)}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  group: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.lineSoft },
  item: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14 },
  icon: { width: 36, height: 36, borderRadius: 12, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  itemBody: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: 14, paddingRight: 14, marginLeft: 12, minHeight: 58 },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  title: { color: colors.ink, fontSize: 16, fontFamily: font.medium },
  sub: { color: colors.mute, fontSize: 13, fontFamily: font.regular, marginTop: 3 },
  value: { color: colors.mute, fontSize: 14, fontFamily: font.mono, fontVariant: ['tabular-nums'] },
});
