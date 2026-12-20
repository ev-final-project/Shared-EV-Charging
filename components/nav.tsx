// ניווט אחיד בכל האפליקציה: לכל מסך פנימי יש כותרת וחץ חזרה.
// אם אין לאן לחזור (למשל אחרי רענון באתר או כניסה מקישור), עוברים למסך ברירת מחדל.
import { Href, router } from 'expo-router';
import { Pressable } from 'react-native';

import { Icon, colors } from '@/components/ui';

export function goBack(fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

// בעברית "אחורה" הוא ימינה.
export function BackButton({ fallback, onPress, color = colors.primaryDark }: { fallback?: Href; onPress?: () => void; color?: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="חזרה"
      hitSlop={8}
      onPress={onPress ?? (() => goBack(fallback ?? '/'))}
      style={({ pressed }) => [{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
      <Icon name={{ ios: 'chevron.right', android: 'arrow_forward', web: 'arrow_forward' }} size={22} color={color} />
    </Pressable>
  );
}

// הגדרות הכותרת לכל Stack של מסכים פנימיים.
export function innerStackOptions(fallback: Href) {
  return {
    headerStyle: { backgroundColor: colors.bg },
    headerShadowVisible: false,
    headerTitleStyle: { fontSize: 18, fontWeight: '700' as const, color: colors.text },
    headerTintColor: colors.primaryDark,
    headerBackVisible: false,
    headerLeft: () => <BackButton fallback={fallback} />,
  };
}
