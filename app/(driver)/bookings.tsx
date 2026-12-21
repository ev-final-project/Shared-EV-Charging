// ההזמנות שלי כנהג: מאושרות, ממתינות והיסטוריה (US-33 עד US-39, US-42, US-104, US-106).
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';

import { BookingList } from '@/components/bookings/BookingCard';
import { EmptyState, PrimaryButton, colors } from '@/components/ui';

export default function MyBookingsScreen() {
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 20, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
      <BookingList
        asHost={false}
        empty={
          <View>
            <EmptyState
              icon={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }}
              title="אין הזמנות עדיין"
              text="בחרו עמדה ביתית במסך החיפוש והזמינו זמן פנוי."
            />
            <PrimaryButton title="חיפוש עמדה" onPress={() => router.navigate('/')} />
          </View>
        }
      />
    </ScrollView>
  );
}
