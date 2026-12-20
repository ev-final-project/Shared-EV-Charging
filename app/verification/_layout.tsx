import { Stack } from 'expo-router';

import { innerStackOptions } from '@/components/nav';

// מסכי האימות נפתחים מטאב "אירוח" וחוזרים אליו.
export default function VerificationLayout() {
  return (
    <Stack screenOptions={innerStackOptions('/hosting')}>
      <Stack.Screen name="upload-id" options={{ title: 'אימות זהות' }} />
      <Stack.Screen name="become-host" options={{ title: 'בקשה להפוך למארח' }} />
    </Stack>
  );
}
