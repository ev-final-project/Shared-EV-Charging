// בחירת רמת העדכונים: מה קופץ כפופ-אפ. העדכונים נשמרים ברשימה בכל רמה.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useNotifications } from '@/components/NotificationsProvider';
import { Icon, Message, colors } from '@/components/ui';
import { NotifyLevel } from '@/lib/notifications';

const LEVELS: { value: NotifyLevel; title: string; text: string }[] = [
  { value: 'all', title: 'כל העדכונים', text: 'כל עדכון חדש קופץ בראש המסך.' },
  { value: 'important', title: 'רק עדכונים חשובים', text: 'רק הזמנות, ביטולים, מקום שהתפנה והחלטות של האדמין.' },
  { value: 'off', title: 'כבוי', text: 'שום דבר לא קופץ. העדכונים עדיין מחכים לך בפעמון.' },
];

export function NotifyLevelPicker() {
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
    <View>
      <Message text={error} />
      <View accessibilityRole="radiogroup">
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
    </View>
  );
}

const s = StyleSheet.create({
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
