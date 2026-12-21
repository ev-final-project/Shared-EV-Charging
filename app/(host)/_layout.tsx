import { Stack } from 'expo-router';

import { innerStackOptions } from '@/components/nav';

// מסכי המארח נפתחים מטאב "אירוח", בלי שורת טאבים משלהם.
export default function HostLayout() {
  return (
    <Stack screenOptions={innerStackOptions('/hosting')}>
      <Stack.Screen name="stations/index" options={{ title: 'העמדות שלי' }} />
      <Stack.Screen name="stations/[id]" options={{ title: 'שעות והנחיות' }} />
      <Stack.Screen name="stations/new" options={{ title: 'הוספת עמדה' }} />
    </Stack>
  );
}
