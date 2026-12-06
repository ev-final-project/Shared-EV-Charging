import { View } from 'react-native';

import { EmptyState, colors } from '@/components/ui';

// Placeholder. The real list comes in stage 6.
export default function MyBookingsScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <EmptyState icon={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }} title="אין הזמנות עדיין" text="הזמנות הטעינה שלכם יופיעו כאן." />
    </View>
  );
}
