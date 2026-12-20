import { Stack } from 'expo-router';

import { colors } from '@/components/ui';

export default function ProfileLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.primaryDark }}>
      <Stack.Screen name="edit" options={{ title: 'עריכת פרופיל' }} />
      <Stack.Screen name="new-password" options={{ title: 'סיסמה חדשה' }} />
      <Stack.Screen name="notifications" options={{ title: 'הגדרות עדכונים' }} />
    </Stack>
  );
}
