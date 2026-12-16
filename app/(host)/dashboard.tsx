import { router } from 'expo-router';
import { View } from 'react-native';

import { EmptyState, PrimaryButton, colors } from '@/components/ui';

// Placeholder. Stations, requests and upcoming reservations come in later stages (US-10).
export default function HostDashboardScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <EmptyState icon={{ ios: 'square.grid.2x2', android: 'dashboard', web: 'dashboard' }} title="לוח בקרה למארח" text="העמדות ובקשות ההזמנה שלכם יופיעו כאן." />
      <View style={{ padding: 20, width: '100%', maxWidth: 440, alignSelf: 'center' }}>
        <PrimaryButton title="הוספת עמדה" onPress={() => router.push('/stations/new')} />
      </View>
    </View>
  );
}
