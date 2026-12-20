import { Stack } from 'expo-router';

export default function AuthLayout() {
  return (
    // בלי אנימציית מעבר: התחברות והרשמה מרגישות כמו מסך אחד.
    <Stack screenOptions={{ headerShown: false, animation: 'none' }}>
      <Stack.Screen name="sign-in" options={{ title: 'התחברות' }} />
      <Stack.Screen name="sign-up" options={{ title: 'הרשמה' }} />
      <Stack.Screen name="forgot-password" options={{ title: 'איפוס סיסמה' }} />
    </Stack>
  );
}
