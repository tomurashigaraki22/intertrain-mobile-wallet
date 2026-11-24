import { ScrollView, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '@/components/Header';
import { Button } from '@/components/Button';
import { FundBox, SafeNote } from '@/components/P2PParts';
import { colors } from '@/theme';
import { success } from '@/lib/haptics';
import { useSession } from '@/lib/wallet/session';

/* Locking a new sell ad's Espees: the ad goes live for buyers the moment the payment is confirmed. */
export default function Fund() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id, payUrl, amount } = useLocalSearchParams<{ id: string; payUrl?: string; amount: string }>();
  const { wallet } = useSession();
  if (!wallet) return <View style={styles.screen} />;
  return (
    <View style={styles.screen}>
      <Header title="Lock your Espees" onBack={() => router.back()} icon="close" inset={false} />
      <ScrollView contentContainerStyle={styles.body}>
        <FundBox wallet={wallet} kind="ad" id={id} payUrl={payUrl} amount={amount} onFunded={success} />
        <SafeNote>Your ad goes live as soon as the Espees are locked. Close it any time and whatever hasn't sold comes back to your Espees wallet.</SafeNote>
      </ScrollView>
      <View style={{ paddingHorizontal: 22, paddingBottom: Math.max(insets.bottom, 16) }}><Button label="Done" variant="secondary" onPress={() => router.back()} /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  body: { paddingHorizontal: 20, paddingTop: 8, gap: 16, flexGrow: 1 },
});
