// הגדרות עדכונים: מה קופץ כפופ-אפ. העדכונים נשמרים ברשימה בכל רמה.
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useNotifications } from '@/components/NotificationsProvider';
import { Icon, Message, colors, radius, shadow } from '@/components/ui';
import { NotifyLevel } from '@/lib/notifications';

const LEVELS: { value: NotifyLevel; title: string; text: string }[] = [
  { value: 'all', title: 'כל העדכונים', text: 'כל עדכון חדש קופץ בראש המסך.' },
  { value: 'important', title: 'רק עדכונים חשובים', text: 'רק אישורים, דחיות ובקשות שמחכות לטיפול שלך.' },
  { value: 'off', title: 'כבוי', text: 'שום דבר לא קופץ. העדכונים עדיין מחכים לך בפעמון.' },
];

export default function NotificationSettingsScreen() {
  const { level, setLevel } = useNotifications();
  const [error, setError] = useState<string | null>(null);

  const choose = async (value: NotifyLevel) => {
    setError(null);
    try {
      await setLevel(value);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={s.content}>
      <Text style={s.intro}>מה יקפוץ לך בראש המסך כשמגיע עדכון חדש?</Text>
      <Message text={error} />
      <View style={s.group} accessibilityRole="radiogroup">
        {LEVELS.map((l, i) => {
          const selected = l.value === level;
          return (
            <View key={l.value}>
              {i > 0 ? <View style={s.divider} /> : null}
              <Pressable
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                onPress={() => choose(l.value)}
                style={({ pressed }) => [s.row, pressed && { backgroundColor: colors.field }]}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={s.title}>{l.title}</Text>
                  <Text style={s.text}>{l.text}</Text>
                </View>
                <View style={[s.radio, selected && s.radioOn]}>
                  {selected ? <Icon name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={14} color="#fff" /> : null}
                </View>
              </Pressable>
            </View>
          );
        })}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  content: { padding: 20, gap: 16, maxWidth: 480, width: '100%', alignSelf: 'center' },
  intro: { fontSize: 15, color: colors.muted },
  group: { backgroundColor: colors.card, borderRadius: radius.lg, overflow: 'hidden', ...shadow },
  divider: { height: 1, backgroundColor: colors.border, marginStart: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  title: { fontSize: 16, fontWeight: '600', color: colors.text },
  text: { fontSize: 14, color: colors.muted },
  radio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },
});
