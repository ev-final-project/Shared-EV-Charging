import { View } from 'react-native';

import { EmptyState, colors } from '@/components/ui';

// Placeholder. The real list comes in stage 2 (US-51).
export default function MyStationsScreen() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <EmptyState icon={{ ios: 'bolt.car', android: 'ev_station', web: 'ev_station' }} title="No stations yet" text="Stations you host will show here." />
    </View>
  );
}
