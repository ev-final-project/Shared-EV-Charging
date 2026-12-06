import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';

// The app has two modes with their own tab bars: app/(driver) and app/(host).
// The last mode is kept on the device so reopening the app restores it (US-14).
export type Mode = 'driver' | 'host';

const STORAGE_KEY = 'app.mode';

// First screen of each mode.
export const MODE_HOME = { driver: '/', host: '/dashboard' } as const;

// Route group each mode lives in, as it appears in useSegments()[0].
export const MODE_GROUP = { driver: '(driver)', host: '(host)' } as const;

// Driver is the default for a first login (US-07).
export async function getMode(): Promise<Mode> {
  const value = await AsyncStorage.getItem(STORAGE_KEY);
  return value === 'host' ? 'host' : 'driver';
}

export async function saveMode(mode: Mode): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, mode);
}

// Forget the mode on sign-out so the next login starts in Driver mode.
export async function clearMode(): Promise<void> {
  await AsyncStorage.removeItem(STORAGE_KEY);
}

// Save the new mode and open its first screen. Same session, no re-login (US-12).
export async function switchMode(mode: Mode): Promise<void> {
  await saveMode(mode);
  router.replace(MODE_HOME[mode]);
}
