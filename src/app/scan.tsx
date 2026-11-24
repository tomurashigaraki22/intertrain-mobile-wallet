import { useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Camera01Icon, Cancel01Icon, FlashlightIcon, FlashlightOffIcon } from '@hugeicons/core-free-icons';
import { Icon } from '@/components/Icon';
import { RailLoader } from '@/components/motion';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '@/components/Button';
import { colors, font, radius, type } from '@/theme';
import { success, warn } from '@/lib/haptics';
import { parseScan, putScan } from '@/lib/scan';

/* Point the camera at someone's QR code to fill in a send. */
export default function Scan() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const [permission, requestPermission] = useCameraPermissions();
  const [err, setErr] = useState('');
  const [torch, setTorch] = useState(false);
  const done = useRef(false);

  const onScan = ({ data }: { data: string }) => {
    if (done.current) return; // the camera reports the same code many times a second
    const r = parseScan(data);
    if (!r) { if (!err) { warn(); setErr("That QR code isn't an Intertrain address."); } return; }
    done.current = true; success();
    if (from === 'send') { putScan(r); router.back(); }
    else router.replace({ pathname: '/send', params: { to: r.to, ...(r.amount ? { amount: r.amount } : {}) } });
  };

  const close = <Pressable onPress={() => router.back()} hitSlop={12} style={[styles.close, { top: insets.top + 8 }]} accessibilityRole="button" accessibilityLabel="Close"><Icon icon={Cancel01Icon} size={24} color="#fff" /></Pressable>;

  if (!permission) return <View style={styles.screen} />;
  if (!permission.granted) return (
    <View style={[styles.screen, styles.center, { paddingHorizontal: 28 }]}>
      {close}
      <View style={styles.badge}><Icon icon={Camera01Icon} size={34} color={colors.gold} /></View>
      <Text style={[type.title2, { textAlign: 'center', marginTop: 20 }]}>Allow camera access</Text>
      <Text style={[type.callout, { color: colors.mute, textAlign: 'center', marginTop: 10 }]}>Kash Wallet uses the camera only to read QR codes when you send money.</Text>
      <View style={{ alignSelf: 'stretch', marginTop: 28 }}>
        {permission.canAskAgain ? <Button label="Allow camera" onPress={requestPermission} /> : <Button label="Open Settings" onPress={() => Linking.openSettings()} />}
      </View>
    </View>
  );

  return (
    <View style={styles.screen}>
      <CameraView style={StyleSheet.absoluteFill} facing="back" enableTorch={torch} barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={onScan} />
      <View style={styles.shade} pointerEvents="none">
        <View style={styles.frame}>
          {/* two lit carriages run laps around the viewfinder while it looks for a code */}
          <RailLoader width={F} height={F} r={radius.lg + 6} stroke={3} color={err ? colors.down : colors.gold} track="rgba(255,255,255,0.14)" trains={2} lap={2600} length={0.16} style={StyleSheet.absoluteFill} />
          {['tl', 'tr', 'bl', 'br'].map((c) => <View key={c} style={[styles.corner, styles[c as 'tl']]} />)}
        </View>
      </View>
      {close}
      <View style={[styles.bottom, { paddingBottom: insets.bottom + 28 }]}>
        <Text style={styles.hint}>{err || 'Scan an Intertrain address QR code'}</Text>
        <Pressable onPress={() => setTorch((t) => !t)} style={[styles.torch, torch && { backgroundColor: colors.gold }]} accessibilityRole="button" accessibilityLabel={torch ? 'Turn off light' : 'Turn on light'}>
          <Icon icon={torch ? FlashlightOffIcon : FlashlightIcon} size={24} color={torch ? colors.onGold : '#fff'} />
        </Pressable>
      </View>
    </View>
  );
}

const F = 250;
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#000' },
  center: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg },
  badge: { width: 80, height: 80, borderRadius: 40, backgroundColor: colors.goldSoft, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', left: 16, width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.4)' },
  shade: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  frame: { width: F, height: F },
  corner: { position: 'absolute', width: 30, height: 30, borderColor: '#fff' },
  tl: { top: -10, left: -10, borderTopWidth: 2.5, borderLeftWidth: 2.5, borderTopLeftRadius: radius.lg + 14 },
  tr: { top: -10, right: -10, borderTopWidth: 2.5, borderRightWidth: 2.5, borderTopRightRadius: radius.lg + 14 },
  bl: { bottom: -10, left: -10, borderBottomWidth: 2.5, borderLeftWidth: 2.5, borderBottomLeftRadius: radius.lg + 14 },
  br: { bottom: -10, right: -10, borderBottomWidth: 2.5, borderRightWidth: 2.5, borderBottomRightRadius: radius.lg + 14 },
  bottom: { position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'center', gap: 18 },
  hint: { color: '#fff', fontSize: 16, fontFamily: font.semibold, textAlign: 'center', paddingHorizontal: 30, textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 6 },
  torch: { width: 58, height: 58, borderRadius: 29, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
});
