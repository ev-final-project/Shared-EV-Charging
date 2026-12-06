import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Message, colors } from '@/components/ui';
import { BEER_SHEVA_CENTER, PublicStation, RADII_KM, nearbyPublicStations } from '@/lib/publicStations';

type Origin = { lat: number; lng: number; label: string };

export default function FindScreen() {
  const [origin, setOrigin] = useState<Origin | null>(null);
  const [radius, setRadius] = useState<number>(5);
  const [stations, setStations] = useState<PublicStation[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const useMyLocation = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Location permission was denied. Showing Beer Sheva center instead.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setOrigin({ lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'Your location' });
    } catch (e) {
      setError((e as Error).message);
      setOrigin({ ...BEER_SHEVA_CENTER, label: 'Beer Sheva center' });
    }
  }, []);

  useEffect(() => {
    useMyLocation();
  }, [useMyLocation]);

  useEffect(() => {
    if (!origin) return;
    setLoading(true);
    nearbyPublicStations(origin.lat, origin.lng, radius)
      .then(setStations)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [origin, radius]);

  return (
    <View style={styles.screen}>
      <View style={styles.header}>
        <Text style={styles.title}>Public chargers near you</Text>
        <Text style={styles.muted}>Government data · Beer Sheva</Text>
        <View style={styles.row}>
          {RADII_KM.map((r) => (
            <Chip key={r} label={`${r} km`} active={radius === r} onPress={() => setRadius(r)} />
          ))}
        </View>
        <View style={styles.row}>
          <Chip label="My location" active={origin?.label === 'Your location'} onPress={useMyLocation} />
          <Chip
            label="Beer Sheva center"
            active={origin?.label === 'Beer Sheva center'}
            onPress={() => setOrigin({ ...BEER_SHEVA_CENTER, label: 'Beer Sheva center' })}
          />
        </View>
        <Message text={error} />
      </View>
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 24 }} />
      ) : (
        <FlatList
          data={stations}
          keyExtractor={(s) => String(s.id)}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            origin ? (
              <Text style={styles.muted}>
                {stations.length} stations within {radius} km of {origin.label.toLowerCase()}
              </Text>
            ) : undefined
          }
          ListEmptyComponent={
            origin ? <Text style={[styles.muted, { marginTop: 12 }]}>No stations in this radius. Try a larger one.</Text> : undefined
          }
          renderItem={({ item }) => <StationCard station={item} />}
        />
      )}
    </View>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

function StationCard({ station: s }: { station: PublicStation }) {
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;
  return (
    <View style={styles.card}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
        <Text style={styles.cardTitle}>{s.name}</Text>
        <Text style={styles.distance}>{s.distance_km.toFixed(1)} km</Text>
      </View>
      {s.address ? <Text style={styles.muted}>{s.address}</Text> : null}
      <Text style={styles.muted}>
        {s.operator} · {s.total_points} points ({s.fast_points} fast, {s.slow_points} regular)
      </Text>
      <Pressable accessibilityRole="link" onPress={() => Linking.openURL(directions)}>
        <Text style={styles.link}>Directions</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { padding: 16, gap: 10, backgroundColor: '#fff', borderBottomWidth: 1, borderColor: colors.border },
  title: { fontSize: 20, fontWeight: '700', color: colors.text },
  muted: { color: colors.muted, fontSize: 14 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderWidth: 1, borderColor: colors.primary, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 7 },
  chipActive: { backgroundColor: colors.primary },
  chipText: { color: colors.primaryDark, fontWeight: '600' },
  list: { padding: 16, gap: 12, maxWidth: 600, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: '#fff', borderRadius: 12, padding: 14, gap: 4, borderWidth: 1, borderColor: colors.border },
  cardTitle: { fontSize: 16, fontWeight: '600', color: colors.text, flex: 1 },
  distance: { fontSize: 15, fontWeight: '700', color: colors.primaryDark },
  link: { color: colors.primaryDark, fontWeight: '600', marginTop: 4 },
});
