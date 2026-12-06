import { Stack } from 'expo-router';

import { colors } from '@/components/ui';

export default function ProfileLayout() {
  return (
    <Stack screenOptions={{ headerTintColor: colors.primaryDark }}>
      <Stack.Screen name="edit" options={{ title: 'Edit profile' }} />
      <Stack.Screen name="new-password" options={{ title: 'New password' }} />
    </Stack>
  );
}
