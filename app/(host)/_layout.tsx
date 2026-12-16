import { Tabs } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { colors } from '@/components/ui';
import { switchMode } from '@/lib/mode';

// Host mode tabs (US-13).
export default function HostLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { borderTopColor: colors.border, backgroundColor: colors.card, height: 64, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 12, fontWeight: '600' },
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTitleStyle: { fontSize: 18, fontWeight: '700', color: colors.text },
        headerRight: SwitchButton,
      }}>
      <Tabs.Screen
        name="dashboard"
        options={{
          title: 'לוח בקרה',
          tabBarIcon: ({ color, size }) => (
            <SymbolView name={{ ios: 'square.grid.2x2', android: 'dashboard', web: 'dashboard' }} tintColor={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="stations/index"
        options={{
          title: 'העמדות שלי',
          tabBarIcon: ({ color, size }) => (
            <SymbolView name={{ ios: 'bolt.car', android: 'ev_station', web: 'ev_station' }} tintColor={color} size={size} />
          ),
        }}
      />
      {/* בלי כפתור בסרגל. לא href: null, כי ב-Expo Router 58 זה גם חוסם את הניווט למסך. */}
      <Tabs.Screen
        name="stations/new"
        options={{ title: 'הוספת עמדה', tabBarButton: () => null, tabBarItemStyle: { display: 'none' } }}
      />
    </Tabs>
  );
}

// Header button to switch mode (US-11). Same session, no re-login (US-12).
function SwitchButton() {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => switchMode('driver')}
      style={({ pressed }) => ({
        marginEnd: 12,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.primary,
        opacity: pressed ? 0.7 : 1,
      })}>
      <Text style={{ color: colors.primaryDark, fontSize: 14, fontWeight: '600' }}>מעבר לנהיגה</Text>
    </Pressable>
  );
}
