import { StyleSheet, Text, View } from 'react-native';

import { colors } from '@/components/ui';

// Placeholder. The real list comes in stage 2 (US-51).
export default function MyStationsScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>My stations</Text>
      <Text style={styles.muted}>Stations you host will show here.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20 },
  title: { fontSize: 20, fontWeight: 'bold', color: colors.text },
  muted: { color: colors.muted },
});
