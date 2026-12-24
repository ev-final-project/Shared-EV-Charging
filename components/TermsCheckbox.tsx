// אישור תנאי השימוש, בהרשמה ובמסך ההשלמה. תנאי שימוש מלאים יתווספו כאן בהמשך.
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, colors, radius } from '@/components/ui';

export const TERMS_TEXT =
  'קיום עמדות הטעינה הביתיות נתון לשיקול דעתם של המארחים בלבד. הסרת עמדה מהאפליקציה מוחקת גם את הצ׳אט וההיסטוריה עם בעל העמדה.';

export function TermsCheckbox({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={`אני מאשר/ת את תנאי השימוש: ${TERMS_TEXT}`}
      onPress={() => onChange(!checked)}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.8 }]}>
      <View style={[s.box, checked && s.boxOn]}>
        {checked ? <Icon name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={16} color="#fff" /> : null}
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={s.title}>אני מאשר/ת את תנאי השימוש</Text>
        <Text style={s.text}>{TERMS_TEXT}</Text>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-start', padding: 12, borderRadius: radius.md, backgroundColor: colors.field },
  box: { width: 24, height: 24, borderRadius: 6, borderWidth: 2, borderColor: colors.muted, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  boxOn: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },
  title: { fontSize: 14, fontWeight: '700', color: colors.text },
  text: { fontSize: 13, color: colors.muted, lineHeight: 19 },
});
