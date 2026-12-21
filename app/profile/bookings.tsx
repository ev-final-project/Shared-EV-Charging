// ההזמנות שלי: נכנסים מהפרופיל (שורה "ההזמנות שלי"), לא מסרגל הטאבים.
// כאן יוצגו כל ההזמנות, הקרובות והקודמות: עמדה, תאריך, שעות, מחיר וסטטוס (US-34).
// טבלת ההזמנות עוד לא קיימת (שלב 6), ולכן כרגע מוצג מצב ריק.
import { ScrollView, StyleSheet } from 'react-native';

import { EmptyState, colors } from '@/components/ui';

export default function MyBookingsScreen() {
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={s.content}>
      <EmptyState
        icon={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }}
        title="אין הזמנות עדיין"
        text="כאן יופיעו כל הזמנות הטעינה שלכם, הקרובות והקודמות: העמדה, התאריך, השעות, המחיר והסטטוס."
      />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  content: { flexGrow: 1, justifyContent: 'center', padding: 20, maxWidth: 480, width: '100%', alignSelf: 'center' },
});
