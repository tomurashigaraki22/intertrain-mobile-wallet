import { Platform } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { FaceIdIcon, FingerPrintIcon } from '@hugeicons/core-free-icons';

export type Bio = { available: boolean; label: string; icon: 'face' | 'finger' };

export const bioIcon = (b: Bio | null | undefined) => (b?.icon === 'face' ? FaceIdIcon : FingerPrintIcon);

/* What this phone offers: Face ID, Touch ID / fingerprint, or nothing. */
export async function biometricKind(): Promise<Bio> {
  if (Platform.OS === 'web') return { available: false, label: 'Biometrics', icon: 'finger' };
  try {
    const [hw, enrolled, types] = await Promise.all([LocalAuthentication.hasHardwareAsync(), LocalAuthentication.isEnrolledAsync(), LocalAuthentication.supportedAuthenticationTypesAsync()]);
    const face = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    return { available: hw && enrolled, label: face ? (Platform.OS === 'ios' ? 'Face ID' : 'Face unlock') : Platform.OS === 'ios' ? 'Touch ID' : 'Fingerprint', icon: face ? 'face' : 'finger' };
  } catch { return { available: false, label: 'Biometrics', icon: 'finger' }; }
}

export async function confirmWithBiometrics(reason: string) {
  if (Platform.OS === 'web') return false;
  try { return (await LocalAuthentication.authenticateAsync({ promptMessage: reason, cancelLabel: 'Use passcode', disableDeviceFallback: true })).success; }
  catch { return false; }
}
