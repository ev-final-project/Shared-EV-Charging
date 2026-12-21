// The app's error screen (Expo Router ErrorBoundary), in Hebrew.
// After a new version is uploaded, a web app that stayed open (e.g. on the iPhone home screen) still runs
// the old code, and when it loads a screen it asks for a file that no longer exists:
// "Requiring unknown module" / chunk load error. In that case we simply reload once to get the new version.
import { ErrorBoundaryProps } from 'expo-router';
import { useEffect } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { PrimaryButton, colors } from '@/components/ui';

const STALE_VERSION = /unknown module|loading chunk|chunkloaderror|dynamically imported module|importing a module script failed/i;
const RELOAD_KEY = 'reloaded-for-new-version';

function reloadOnceForNewVersion(error: Error): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  if (!STALE_VERSION.test(`${error?.name} ${error?.message}`)) return false;
  const last = Number(sessionStorage.getItem(RELOAD_KEY) ?? 0);
  if (Date.now() - last < 30_000) return false; // already tried just now: show the error instead of looping
  sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  window.location.reload();
  return true;
}

export function AppErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const reloading = Platform.OS === 'web' && typeof window !== 'undefined' && STALE_VERSION.test(`${error?.name} ${error?.message}`);

  useEffect(() => {
    reloadOnceForNewVersion(error);
  }, [error]);

  const again = () => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') window.location.reload();
    else retry();
  };

  return (
    <View style={s.screen}>
      <Text accessibilityRole="header" style={s.title}>
        {reloading ? 'מעדכנים לגרסה החדשה…' : 'משהו השתבש'}
      </Text>
      <Text style={s.text}>
        {reloading ? 'האפליקציה עודכנה. עוד רגע היא תיטען מחדש.' : 'אפשר לנסות שוב. אם זה חוזר, סגרו את האפליקציה ופתחו אותה מחדש.'}
      </Text>
      <PrimaryButton title="לטעון מחדש" onPress={again} />
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', padding: 24, gap: 12, backgroundColor: colors.bg },
  title: { fontSize: 24, fontWeight: '700', color: colors.text, textAlign: 'right' },
  text: { fontSize: 16, color: colors.muted, textAlign: 'right', marginBottom: 8 },
});
