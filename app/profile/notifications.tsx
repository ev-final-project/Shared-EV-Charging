// הגדרות עדכונים מתוך הפרופיל. אותה בחירה זמינה גם בחלון של הפעמון.
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { NotifyLevelPicker } from '@/components/NotifyLevelPicker';
import { colors, radius, shadow } from '@/components/ui';

export default function NotificationSettingsScreen() {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={s.content}>
      <Text style={s.intro}>מה יקפוץ לך בראש המסך כשמגיע עדכון חדש?</Text>
      <View style={s.group}>
        <NotifyLevelPicker />
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  content: { padding: 20, gap: 16, maxWidth: 480, width: '100%', alignSelf: 'center' },
  intro: { fontSize: 15, color: colors.muted },
  group: { backgroundColor: colors.card, borderRadius: radius.lg, overflow: 'hidden', ...shadow },
});
