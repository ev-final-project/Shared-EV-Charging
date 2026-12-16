import { Stack } from 'expo-router';

import { colors } from '@/components/ui';

// מסכי המארח נפתחים מטאב "אירוח", בלי שורת טאבים משלהם.
export default function HostLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.bg },
        headerShadowVisible: false,
        headerTitleStyle: { fontSize: 18, fontWeight: '700', color: colors.text },
        headerTintColor: colors.primaryDark,
      }}>
      <Stack.Screen name="stations/index" options={{ title: 'העמדות שלי' }} />
      <Stack.Screen name="stations/new" options={{ title: 'הוספת עמדה' }} />
    </Stack>
  );
}
