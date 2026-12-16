import { Session } from '@supabase/supabase-js';
import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { I18nManager, Platform } from 'react-native';

import { MODE_GROUP, MODE_HOME, Mode, clearMode, getMode, saveMode } from '@/lib/mode';
import { supabase } from '@/lib/supabase';

export { ErrorBoundary } from 'expo-router';

// Hebrew UI: right-to-left on native (web: set on <html> below and in +html.tsx). Native applies it after an app restart.
I18nManager.allowRTL(true);
I18nManager.forceRTL(true);
if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.dir = 'rtl';
  document.documentElement.lang = 'he';
}

// פונטים לאתר (Google Fonts, רישיון OFL): Varela Round לכותרות (role="heading", כלומר accessibilityRole="header"),
// ו-Heebo לשאר הטקסט. האייקונים (aria-hidden) שומרים על הפונט שלהם.
const FONT_CSS = `
body *:not([aria-hidden="true"]):not([role="heading"]):not([role="heading"] *) {
  font-family: 'Heebo', system-ui, sans-serif !important;
}
[role="heading"]:not([aria-hidden="true"]), [role="heading"] *:not([aria-hidden="true"]) {
  font-family: 'Varela Round', 'Heebo', system-ui, sans-serif !important;
}
/* מסגרת פוקוס ברורה למי שמנווט במקלדת */
:focus-visible {
  outline: 3px solid #047857 !important;
  outline-offset: 2px;
}`;

function loadWebFont() {
  if (document.getElementById('app-font')) return;
  const link = document.createElement('link');
  link.id = 'app-font';
  link.rel = 'stylesheet';
  link.href = 'https://fonts.googleapis.com/css2?family=Varela+Round&family=Heebo:wght@300..900&display=swap';
  document.head.appendChild(link);
  const style = document.createElement('style');
  style.textContent = FONT_CSS;
  document.head.appendChild(style);
}
if (Platform.OS === 'web' && typeof document !== 'undefined') loadWebFont();

export default function RootLayout() {
  const [session, setSession] = useState<Session | null>(null);
  const [savedMode, setSavedMode] = useState<Mode>('driver');
  const [ready, setReady] = useState(false);
  const restored = useRef(false);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    Promise.all([supabase.auth.getSession(), getMode()]).then(([{ data }, mode]) => {
      setSession(data.session);
      setSavedMode(mode);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession);
      if (event === 'SIGNED_OUT') clearMode();
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!ready) return;
    const group = segments[0];
    const inAuthGroup = group === '(auth)';
    const modeOfGroup: Mode | null =
      group === MODE_GROUP.driver ? 'driver' : group === MODE_GROUP.host ? 'host' : null;

    if (!session) {
      if (!inAuthGroup) router.replace('/sign-in');
      return;
    }
    if (inAuthGroup) {
      // Just signed in: open the saved mode (Driver on a first login).
      getMode().then((mode) => router.replace(MODE_HOME[mode]));
      return;
    }
    if (!restored.current) {
      // App reopened with a session: go back to the last mode (US-14).
      restored.current = true;
      if (modeOfGroup && modeOfGroup !== savedMode) {
        router.replace(MODE_HOME[savedMode]);
        return;
      }
    }
    // Keep storage in step with what is on screen (e.g. browser back button).
    if (modeOfGroup) saveMode(modeOfGroup);
  }, [ready, session, savedMode, segments, router]);

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(auth)" />
      <Stack.Screen name="(driver)" />
      <Stack.Screen name="(host)" />
    </Stack>
  );
}
