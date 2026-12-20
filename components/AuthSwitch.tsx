// מתג בין התחברות להרשמה בראש הכרטיס. מחליף את המסך במקום, בלי לפתוח מסך חדש.
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, radius } from '@/components/ui';

const TABS = [
  { key: 'sign-in', label: 'התחברות', href: '/sign-in' },
  { key: 'sign-up', label: 'הרשמה', href: '/sign-up' },
] as const;

export function AuthSwitch({ active }: { active: 'sign-in' | 'sign-up' }) {
  return (
    <View style={s.wrap} accessibilityRole="tablist">
      {TABS.map((t) => {
        const on = t.key === active;
        return (
          <Pressable
            key={t.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            onPress={() => (on ? null : router.replace(t.href))}
            style={[s.tab, on && s.tabOn]}>
            <Text style={[s.text, on && s.textOn]}>{t.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flexDirection: 'row', backgroundColor: colors.field, borderRadius: radius.md, padding: 4, gap: 4 },
  tab: { flex: 1, minHeight: 44, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: colors.card, boxShadow: '0 1px 3px rgba(16,24,40,0.12)' },
  text: { fontSize: 15, fontWeight: '600', color: colors.muted },
  textOn: { color: colors.text, fontWeight: '800' },
});
