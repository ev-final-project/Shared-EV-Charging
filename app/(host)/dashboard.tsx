import { StyleSheet, Text, View } from 'react-native';

// Placeholder. Stations, requests and upcoming reservations come in later stages (US-10).
export default function HostDashboardScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Host dashboard</Text>
      <Text style={styles.muted}>Your stations and booking requests will show here.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20 },
  title: { fontSize: 20, fontWeight: 'bold' },
  muted: { color: '#64748B' },
});
