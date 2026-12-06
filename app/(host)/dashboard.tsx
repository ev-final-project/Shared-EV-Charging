import { View } from 'react-native';

import { EmptyState, colors } from '@/components/ui';

// Placeholder. Stations, requests and upcoming reservations come in later stages (US-10).
export default function HostDashboardScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <EmptyState icon={{ ios: 'square.grid.2x2', android: 'dashboard', web: 'dashboard' }} title="לוח בקרה למארח" text="העמדות ובקשות ההזמנה שלכם יופיעו כאן." />
    </View>
  );
}
