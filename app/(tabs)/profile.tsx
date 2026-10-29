import { Button, StyleSheet, Text, View } from 'react-native';

import { supabase } from '@/lib/supabase';

export default function ProfileScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>הפרופיל שלי</Text>
      <Button title="התנתקות" onPress={() => supabase.auth.signOut()} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16 },
  title: { fontSize: 20, fontWeight: 'bold' },
});
