import { Stack } from 'expo-router';

import { innerStackOptions } from '@/components/nav';

export default function ProfileLayout() {
  return (
    <Stack screenOptions={innerStackOptions('/profile')}>
      <Stack.Screen name="bookings" options={{ title: 'ההזמנות שלי' }} />
      <Stack.Screen name="request" options={{ title: 'בקשת טעינה' }} />
      <Stack.Screen name="charge" options={{ title: 'פרטי טעינה' }} />
      <Stack.Screen name="edit" options={{ title: 'עריכת פרופיל' }} />
      <Stack.Screen name="new-password" options={{ title: 'סיסמה חדשה' }} />
      <Stack.Screen name="notifications" options={{ title: 'הגדרות עדכונים' }} />
    </Stack>
  );
}
