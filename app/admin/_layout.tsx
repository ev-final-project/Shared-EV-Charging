// מעטפת מסכי האדמין: מי שאינו אדמין מוחזר למסך הבית (US-100).
// זו נוחות בלבד; ההגנה האמיתית היא ההרשאות במסד הנתונים.
import { Redirect, Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';

import { innerStackOptions } from '@/components/nav';
import { colors } from '@/components/ui';
import { peek } from '@/lib/cache';
import { Profile, getMyProfile } from '@/lib/profile';

export default function AdminLayout() {
  // מהזיכרון אם כבר נטען, כדי שלא יופיע מסך טעינה בכל כניסה.
  const [isAdmin, setIsAdmin] = useState<boolean | null>(() => {
    const cached = peek<Profile>('profile');
    return cached ? cached.role === 'admin' : null;
  });

  useEffect(() => {
    getMyProfile()
      .then((p) => setIsAdmin(p.role === 'admin'))
      .catch(() => setIsAdmin(false));
  }, []);

  if (isAdmin === null) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }
  if (!isAdmin) return <Redirect href="/" />;

  return (
    <Stack screenOptions={innerStackOptions('/profile')}>
      <Stack.Screen name="requests" options={{ title: 'בקשות ממתינות' }} />
      <Stack.Screen name="request-details" options={{ title: 'פרטי בקשה' }} />
      <Stack.Screen name="questions" options={{ title: 'שאלות הטופס לבעלי עמדות' }} />
    </Stack>
  );
}
