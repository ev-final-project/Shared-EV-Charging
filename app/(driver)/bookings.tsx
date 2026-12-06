import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/components/ui';

// Placeholder. The real list comes in stage 6.
export default function MyBookingsScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>My bookings</Text>
      <Text style={styles.muted}>Your charging bookings will show here.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20 },
  title: { fontSize: 20, fontWeight: 'bold', color: colors.text },
  muted: { color: colors.muted },
});
