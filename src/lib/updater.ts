/**
 * Updates from the WorldStreet Store (store.worldstreetgold.com/kashwallet).
 *  - New APKs: the store updater checks on launch and on every return to the foreground; UpdateBanner offers it.
 *  - OTA (JavaScript-only) updates come through expo-updates, pointed at the store in app.json.
 *  - Launches and fatal crashes are reported so the store can halt a bad OTA rollout by itself.
 */
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StoreUpdater } from 'worldstreet-store-updater';

export const STORE_URL = 'https://store.worldstreetgold.com';
export const updater = new StoreUpdater({ packageName: 'com.worldstreet.intertrain', storeUrl: STORE_URL, storage: AsyncStorage });

let wired = false;
/** Once per app run: report a good launch, and report fatal JS errors before the app goes down. */
export function startUpdateReporting() {
  if (wired || Platform.OS !== 'android') return;
  wired = true;
  void updater.reportLaunch().catch(() => {});
  const g = globalThis as unknown as { ErrorUtils?: { getGlobalHandler(): (e: unknown, fatal?: boolean) => void; setGlobalHandler(h: (e: unknown, fatal?: boolean) => void): void } };
  const eu = g.ErrorUtils;
  if (!eu) return;
  const prev = eu.getGlobalHandler();
  eu.setGlobalHandler((e, fatal) => {
    if (fatal) void updater.reportCrash(e).catch(() => {});
    prev(e, fatal);
  });
}
