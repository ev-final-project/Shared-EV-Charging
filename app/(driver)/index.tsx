import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Chip, EmptyState, Icon, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import { PublicStation, RADII_KM, nearbyPublicStations } from '@/lib/publicStations';

type Coords = { lat: number; lng: number };

export default function FindScreen() {
  const [coords, setCoords] = useState<Coords | null>(null);
  const [radiusKm, setRadiusKm] = useState<number>(5);
  const [stations, setStations] = useState<PublicStation[]>([]);
  const [locating, setLocating] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const locate = useCallback(async () => {
    setError(null);
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('Allow location access to see chargers near you.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLocating(false);
    }
  }, []);

  useEffect(() => {
    locate();
  }, [locate]);

  useEffect(() => {
    if (!coords) return;
    setLoading(true);
    nearbyPublicStations(coords.lat, coords.lng, radiusKm)
      .then(setStations)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [coords, radiusKm]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>PUBLIC CHARGERS · BEER SHEVA</Text>
        <Text style={styles.title}>Find a charger</Text>
        <View style={styles.chips}>
          {RADII_KM.map((r) => (
            <Chip key={r} label={`${r} km`} active={radiusKm === r} onPress={() => setRadiusKm(r)} />
          ))}
          <Pressable accessibilityRole="button" accessibilityLabel="Refresh my location" onPress={locate} style={styles.locateBtn}>
            <Icon name={{ ios: 'location.fill', android: 'my_location', web: 'my_location' }} size={18} color={colors.primaryDark} />
          </Pressable>
        </View>
      </View>

      {locating || loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.muted}>{locating ? 'Finding your location…' : 'Loading chargers…'}</Text>
        </View>
      ) : !coords ? (
        <View style={{ flex: 1 }}>
          <EmptyState
            icon={{ ios: 'location.slash', android: 'location_off', web: 'location_off' }}
            title="Location is off"
            text={error ?? 'We need your location to show nearby chargers.'}
          />
          <View style={{ paddingHorizontal: 24, paddingBottom: 32 }}>
            <PrimaryButton title="Try again" icon={{ ios: 'location.fill', android: 'my_location', web: 'my_location' }} onPress={locate} />
          </View>
        </View>
      ) : (
        <FlatList
          data={stations}
          keyExtractor={(s) => String(s.id)}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <Text style={styles.count}>
              {stations.length} {stations.length === 1 ? 'charger' : 'chargers'} within {radiusKm} km
            </Text>
          }
          ListEmptyComponent={
            <EmptyState
              icon={{ ios: 'bolt.slash', android: 'ev_station', web: 'ev_station' }}
              title="No chargers nearby"
              text={error ?? 'Try a larger radius. Public data currently covers Beer Sheva.'}
            />
          }
          renderItem={({ item }) => <StationCard station={item} />}
        />
      )}
    </SafeAreaView>
  );
}

function StationCard({ station: s }: { station: PublicStation }) {
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${s.lat},${s.lng}`;
  return (
    <View style={styles.card}>
      <View style={styles.cardTop}>
        <View style={styles.bolt}>
          <Icon name={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }} size={20} color="#fff" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {s.name}
          </Text>
          {s.address ? (
            <Text style={styles.muted} numberOfLines={1}>
              {s.address}
            </Text>
          ) : null}
        </View>
        <View style={styles.distance}>
          <Text style={styles.distanceText}>{s.distance_km.toFixed(1)} km</Text>
        </View>
      </View>
      <View style={styles.badges}>
        {s.fast_points > 0 ? <Badge label={`${s.fast_points} fast`} fast /> : null}
        {s.slow_points > 0 ? <Badge label={`${s.slow_points} regular`} /> : null}
        <Text style={[styles.muted, { marginLeft: 'auto' }]}>{s.operator}</Text>
      </View>
      <Pressable
        accessibilityRole="link"
        onPress={() => Linking.openURL(directions)}
        style={({ pressed }) => [styles.directions, pressed && { opacity: 0.7 }]}>
        <Icon name={{ ios: 'arrow.triangle.turn.up.right.diamond.fill', android: 'directions', web: 'directions' }} size={18} color={colors.primaryDark} />
        <Text style={styles.directionsText}>Directions</Text>
      </Pressable>
    </View>
  );
}

function Badge({ label, fast }: { label: string; fast?: boolean }) {
  return (
    <View style={[styles.badge, fast && { backgroundColor: '#FEF3C7' }]}>
      <Text style={[styles.badgeText, fast && { color: '#92400E' }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14, gap: 6 },
  eyebrow: { fontSize: 12, fontWeight: '700', color: colors.primaryDark, letterSpacing: 1 },
  title: { fontSize: 32, fontWeight: '800', color: colors.text, letterSpacing: -0.8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8, alignItems: 'center' },
  locateBtn: {
    marginLeft: 'auto',
    width: 40,
    height: 40,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  muted: { color: colors.muted, fontSize: 14 },
  count: { color: colors.muted, fontSize: 14, fontWeight: '500', marginBottom: 2 },
  list: { paddingHorizontal: 20, paddingBottom: 24, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center', flexGrow: 1 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, gap: 12, ...shadow },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  bolt: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  distance: { backgroundColor: colors.field, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  distanceText: { fontSize: 13, fontWeight: '700', color: colors.text },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  badge: { backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  directions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    paddingVertical: 11,
  },
  directionsText: { color: colors.primaryDark, fontWeight: '700', fontSize: 15 },
});
