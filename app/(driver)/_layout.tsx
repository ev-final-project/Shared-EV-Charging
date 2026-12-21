import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { VerifiedMark } from '@/components/Avatar';
import { NotificationBell } from '@/components/NotificationBell';
import { colors } from '@/components/ui';
import { peek, useCacheValue } from '@/lib/cache';
import { Profile, getMyProfile } from '@/lib/profile';

// הטאבים של האפליקציה. אין מעבר בין מצבים: האירוח הוא טאב (ראו hosting.tsx).
// "ההזמנות שלי" אינו טאב: הוא שורה בפרופיל (profile/bookings.tsx).
export default function DriverLayout() {
  // באייפון עם פס בית (ופינות מעוגלות) מוסיפים את הגובה שלו, כדי שהאייקונים לא ייחתכו.
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        // מעבר רך בין הטאבים במקום קפיצה.
        animation: 'fade',
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          borderTopColor: colors.border,
          backgroundColor: colors.card,
          height: 64 + bottom,
          paddingTop: 6,
          paddingBottom: Math.max(bottom, 6),
        },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTitleStyle: { fontSize: 18, fontWeight: '700', color: colors.text },
        headerRight: () => (
          <View style={{ paddingHorizontal: 12 }}>
            <NotificationBell />
          </View>
        ),
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'חיפוש',
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} tintColor={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="hosting"
        options={{
          title: 'אירוח',
          tabBarIcon: ({ color, size }) => (
            <SymbolView name={{ ios: 'bolt.car', android: 'ev_station', web: 'ev_station' }} tintColor={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'הפרופיל שלי',
          tabBarIcon: ({ color, size }) => <ProfileTabIcon color={String(color)} size={size} />,
        }}
      />
    </Tabs>
  );
}

// אייקון הפרופיל בסרגל: עם V קטן לספק מאומת לאירוח.
function ProfileTabIcon({ color, size }: { color: string; size: number }) {
  const profile = useCacheValue<Profile>('profile');
  useEffect(() => {
    if (!peek('profile')) getMyProfile().catch(() => {});
  }, []);
  return (
    <View>
      <SymbolView name={{ ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' }} tintColor={color} size={size} />
      {profile?.is_host ? <VerifiedMark size={13} style={{ position: 'absolute', bottom: -2, end: -4 }} /> : null}
    </View>
  );
}
