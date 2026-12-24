import { Session } from '@supabase/supabase-js';
import { Stack, useRouter, useSegments } from 'expo-router';
import { useEffect, useState } from 'react';
import { I18nManager, Platform } from 'react-native';

import { BusyProvider } from '@/components/BusyOverlay';
import { IntroAnimation } from '@/components/IntroAnimation';
import { NotificationsProvider } from '@/components/NotificationsProvider';
import { WebGestures } from '@/components/WebGestures';
import { clearCache, put } from '@/lib/cache';
import { getOnboardingState } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

export { AppErrorBoundary as ErrorBoundary } from '@/components/AppErrorBoundary';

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
  const [ready, setReady] = useState(false);
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setReady(true);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, newSession) => {
      // משתמש אחר (או אף אחד): לא מציגים נתונים של הקודם.
      if (!newSession) clearCache();
      setSession(newSession);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  // לא מחוברים: למסך ההתחברות. רק התחברו: לחיפוש (US-07).
  useEffect(() => {
    if (!ready) return;
    const inAuthGroup = segments[0] === '(auth)';
    if (!session && !inAuthGroup) router.replace('/sign-in');
    else if (session && inAuthGroup) router.replace('/');
  }, [ready, session, segments, router]);

  // מחוברים בלי כתובת בית או בלי אישור תנאים: פעם אחת למסך ההשלמה. נבדק פעם אחת לכל משתמש.
  const userId = session?.user.id ?? null;
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    getOnboardingState()
      .then((state) => {
        if (cancelled) return;
        put('onboarding', state);
        if (state.needsHome || state.needsTerms) {
          router.replace({ pathname: '/onboarding', params: { home: state.needsHome ? '1' : '0', terms: state.needsTerms ? '1' : '0' } });
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [userId, router]);

  return (
    <BusyProvider>
      <NotificationsProvider userId={userId}>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(auth)" />
          <Stack.Screen name="(driver)" />
          <Stack.Screen name="(host)" />
          <Stack.Screen name="onboarding" options={{ gestureEnabled: false }} />
        </Stack>
        {/* הנפשת פתיחה, לתצוגה בלבד: מעל המסכים שנטענים מתחתיה */}
        <IntroAnimation />
        {/* באתר: משיכה למטה מרעננת, נגיעה בשעון גוללת למעלה */}
        <WebGestures />
      </NotificationsProvider>
    </BusyProvider>
  );
}
