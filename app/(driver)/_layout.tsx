import { Tabs } from 'expo-router';
import { Pressable, Text } from 'react-native';
import { SymbolView } from 'expo-symbols';

import { switchMode } from '@/lib/mode';

// Driver mode tabs (US-07, US-13).
export default function DriverLayout() {
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: '#0F766E',
        headerRight: SwitchButton,
      }}>
      <Tabs.Screen
        name="index"
        options={{
          title: 'Find',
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
        borderColor: '#14B8A6',
        opacity: pressed ? 0.7 : 1,
      })}>
      <Text style={{ color: '#0F766E', fontSize: 14, fontWeight: '600' }}>Switch to hosting</Text>
    </Pressable>
  );
}
