import '@/lib/polyfills';
import { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts } from 'expo-font';
import { SpaceGrotesk_400Regular, SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { SessionProvider, useSession } from '@/lib/wallet/session';
import { UpdateBanner } from '@/components/UpdateBanner';
import { startUpdateReporting } from '@/lib/updater';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync();

/* Sends people where they belong: no wallet -> welcome, wallet but locked -> unlock, unlocked -> home. */
function Gate() {
  const { status } = useSession();
  const segments = useSegments() as string[];
  const router = useRouter();
  useEffect(() => {
    if (status === 'loading') return;
    SplashScreen.hideAsync();
    startUpdateReporting();
    const top = segments[0];
    if (status === 'none' && top !== '(onboarding)') router.replace('/welcome');
    else if (status === 'locked' && top !== 'unlock') router.replace('/unlock');
    else if (status === 'unlocked' && (top === '(onboarding)' || top === 'unlock' || !top)) router.replace('/home');
  }, [status, segments, router]);
  return null;
}

export default function RootLayout() {
  const [fontsReady, fontError] = useFonts({ SpaceGrotesk_400Regular, SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold, JetBrainsMono_500Medium, JetBrainsMono_700Bold });
  // never hold the wallet hostage to a font: if loading fails, carry on with the system face
  const ready = fontsReady || !!fontError;
  return (
    <SessionProvider>
      <StatusBar style="light" />
      {ready && <Gate />}
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'fade_from_bottom' }}>
        <Stack.Screen name="receive" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="send" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="secret" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="buy" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="faq" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="p2p/take" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="p2p/trade" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="p2p/post" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="p2p/bank" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="p2p/wallet" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="p2p/fund" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
        <Stack.Screen name="scan" options={{ presentation: 'fullScreenModal', animation: 'fade' }} />
      </Stack>
      {ready && <UpdateBanner />}
    </SessionProvider>
  );
}
