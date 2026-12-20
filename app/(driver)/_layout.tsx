import { Tabs } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { NotificationBell } from '@/components/NotificationBell';
import { colors } from '@/components/ui';

// הטאבים של האפליקציה. אין מעבר בין מצבים: האירוח הוא טאב (ראו hosting.tsx).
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
        name="bookings"
        options={{
          title: 'ההזמנות שלי',
          tabBarIcon: ({ color, size }) => (
            <SymbolView name={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }} tintColor={color} size={size} />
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
          tabBarIcon: ({ color, size }) => (
            <SymbolView name={{ ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' }} tintColor={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}
