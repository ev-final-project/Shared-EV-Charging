import { Tabs } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { colors } from '@/components/ui';
import { switchMode } from '@/lib/mode';

// Driver mode tabs (US-07, US-13).
export default function DriverLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: '#98A2B3',
        tabBarStyle: { borderTopColor: colors.border, backgroundColor: colors.card, height: 64, paddingTop: 6 },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTitleStyle: { fontSize: 18, fontWeight: '700', color: colors.text },
        headerRight: SwitchButton,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Find',
          headerShown: false,
          tabBarIcon: ({ color, size }) => (
            <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} tintColor={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="bookings"
        options={{
          title: 'My bookings',
          tabBarIcon: ({ color, size }) => (
            <SymbolView name={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }} tintColor={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'My profile',
          tabBarIcon: ({ color, size }) => (
            <SymbolView name={{ ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' }} tintColor={color} size={size} />
          ),
        }}
      />
    </Tabs>
  );
}

// Header button to switch mode (US-09). Same session, no re-login (US-12).
function SwitchButton() {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => switchMode('host')}
      style={({ pressed }) => ({
        marginRight: 12,
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        borderWidth: 1,
        borderColor: colors.primary,
        opacity: pressed ? 0.7 : 1,
      })}>
      <Text style={{ color: colors.primaryDark, fontSize: 14, fontWeight: '600' }}>Switch to hosting</Text>
    </Pressable>
  );
}
