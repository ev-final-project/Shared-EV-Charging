import { Stack } from 'expo-router';

import { innerStackOptions } from '@/components/nav';

// מסכי המארח נפתחים מטאב "אירוח", בלי שורת טאבים משלהם.
export default function HostLayout() {
  return (
    <Stack screenOptions={innerStackOptions('/hosting')}>
      <Stack.Screen name="stations/index" options={{ title: 'העמדות שלי' }} />
      <Stack.Screen name="stations/new" options={{ title: 'הוספת עמדה' }} />
      <Stack.Screen name="stations/[id]" options={{ title: 'ניהול העמדה' }} />
      <Stack.Screen name="stations/queue" options={{ title: 'התור של העמדה' }} />
      <Stack.Screen name="settings" options={{ title: 'הגדרות אירוח' }} />
      <Stack.Screen name="chat" options={{ title: 'צ׳אט' }} />
      <Stack.Screen name="history" options={{ title: 'היסטוריית טעינות' }} />
    </Stack>
  );
}
