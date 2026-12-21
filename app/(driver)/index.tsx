// מסך החיפוש: מסננים, מפה חיה ומתחתיה רשימה, על אותן עמדות (US-19 עד US-24, US-113, US-117).
// לחיצה על סמן מציגה את הכרטיס של העמדה בראש הרשימה. במסך רחב המפה והרשימה זו לצד זו.
import { router } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, SectionList, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NotificationBell } from '@/components/NotificationBell';
import { StationMap } from '@/components/StationMap';
import { BandHeader, StationCard, findStyles as styles } from '@/components/stations/StationCards';
import { FilterNote, StationFilters } from '@/components/stations/StationFilters';
import { EmptyState, Icon, Message, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import { DISTANCE_BANDS, distanceBand } from '@/lib/distance';
import { hasGoogleMaps } from '@/lib/maps/google';
import { NO_FILTERS, Station, applyFilters, setFilters, useFilters } from '@/lib/stations/nearby';
import { MAX_RADIUS_KM, useNearbyStations } from '@/lib/useNearbyStations';

// כמה עמדות מציגים לכל היותר בכל טווח מרחק.
const PER_BAND = 10;
const WIDE = 900;

// המפה קיימת כרגע רק באתר. בטלפון (Expo Go) מוצגת רק הרשימה.
const MAP_AVAILABLE = Platform.OS === 'web' && hasGoogleMaps;

// מחלק לטווחים (העמדות כבר ממוינות מהקרובה), ושומר עד PER_BAND בכל טווח.
function groupByBand(stations: Station[]) {
  return DISTANCE_BANDS.map((band) => {
    const all = stations.filter((s) => distanceBand(s.distance_km) === band);
    return { band, total: all.length, data: all.slice(0, PER_BAND) };
  }).filter((section) => section.total > 0);
}

const openMap = (params?: { id: string; route: string }) => router.push({ pathname: '/map', params });

export default function FindScreen() {
  const { coords, stations: all, locating, loading, error, locate } = useNearbyStations();
  const filters = useFilters();
  const stations = useMemo(() => applyFilters(all, filters), [all, filters]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapFailed, setMapFailed] = useState(false);
  const selected = stations.find((s) => s.id === selectedId) ?? null;
  const sections = useMemo(() => groupByBand(stations.filter((s) => s.id !== selectedId)), [stations, selectedId]);
  const { width, height } = useWindowDimensions();
  const wide = width >= WIDE;
  const showMap = MAP_AVAILABLE && !mapFailed;
  const list = useRef<SectionList<Station>>(null);
  const failMap = useCallback(() => setMapFailed(true), []);

  const select = useCallback((id: string | null) => {
    setSelectedId(id);
    if (id) list.current?.getScrollResponder()?.scrollTo({ y: 0, animated: true });
  }, []);

  const card = (s: Station) => <StationCard station={s} onRoute={showMap ? () => openMap({ id: s.id, route: '1' }) : undefined} />;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={[styles.header, { paddingBottom: 10 }]}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { flex: 1, fontSize: 26 }]} accessibilityRole="header">
            מצאו עמדת טעינה
          </Text>
          <Pressable accessibilityRole="button" accessibilityLabel="רענון המיקום שלי" onPress={locate} style={styles.locateBtn}>
            <Icon name={{ ios: 'location.fill', android: 'my_location', web: 'my_location' }} size={18} color={colors.primaryDark} />
          </Pressable>
          <NotificationBell />
        </View>
      </View>

      {locating || loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.muted}>{locating ? 'מאתרים את המיקום שלכם…' : 'טוענים עמדות…'}</Text>
        </View>
      ) : !coords ? (
        <View style={{ flex: 1 }}>
          <EmptyState
            icon={{ ios: 'location.slash', android: 'location_off', web: 'location_off' }}
            title="המיקום כבוי"
            text={error ?? 'צריך את המיקום שלכם כדי להציג עמדות קרובות.'}
          />
          <View style={{ paddingHorizontal: 24, paddingBottom: 32 }}>
            <PrimaryButton title="נסו שוב" icon={{ ios: 'location.fill', android: 'my_location', web: 'my_location' }} onPress={locate} />
          </View>
        </View>
      ) : (
        <>
          <StationFilters />
          <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', marginTop: 10 }}>
            {showMap ? (
              <View style={[s.map, wide ? { flex: 1, marginBottom: 20 } : { height: Math.max(200, height * 0.32) }]}>
                <StationMap me={coords} stations={stations} selectedId={selectedId} onSelect={select} onFail={failMap} />
                <Pressable accessibilityRole="button" accessibilityLabel="פתיחת המפה במסך מלא" onPress={() => openMap()} style={s.expand}>
                  <Icon name={{ ios: 'arrow.up.left.and.arrow.down.right', android: 'fullscreen', web: 'fullscreen' }} size={22} color={colors.primaryDark} />
                </Pressable>
              </View>
            ) : null}
            <SectionList
              ref={list}
              style={{ flex: 1 }}
              sections={sections}
              keyExtractor={(x) => x.id}
              contentContainerStyle={[styles.list, { paddingTop: 12 }]}
              stickySectionHeadersEnabled={false}
              ListHeaderComponent={
                <View style={{ gap: 12 }}>
                  <Text style={styles.count} accessibilityLiveRegion="polite">
                    {stations.length === 1 ? 'נמצאה עמדה אחת' : `נמצאו ${stations.length} עמדות`} עד {filters.maxKm} ק״מ ממך
                  </Text>
                  <FilterNote />
                  <Message text={error} />
                  {mapFailed ? <Text style={styles.muted}>המפה לא זמינה כרגע. כל העמדות מופיעות ברשימה.</Text> : null}
                  {selected ? (
                    <>
                      <Text style={styles.bandTitle}>העמדה שבחרת במפה</Text>
                      {card(selected)}
                    </>
                  ) : null}
                </View>
              }
              renderSectionHeader={({ section }) => <BandHeader band={section.band} shown={section.data.length} total={section.total} />}
              ListEmptyComponent={
                selected ? undefined : all.length ? (
                  <View>
                    <EmptyState
                      icon={{ ios: 'line.3.horizontal.decrease.circle', android: 'filter_alt_off', web: 'filter_alt_off' }}
                      title="אין עמדות שמתאימות לסינון"
                      text="נסו מרחק גדול יותר או פחות מסננים."
                    />
                    <PrimaryButton title="ניקוי הסינון" variant="outline" onPress={() => setFilters(NO_FILTERS)} />
                  </View>
                ) : (
                  <EmptyState
                    icon={{ ios: 'bolt.slash', android: 'ev_station', web: 'ev_station' }}
                    title="אין עמדות קרובות"
                    text={`אין עמדות עד ${MAX_RADIUS_KM} ק״מ ממך. הנתונים הציבוריים מכסים כרגע את באר שבע.`}
                  />
                )
              }
              renderItem={({ item }) => card(item)}
            />
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  map: { marginHorizontal: 20, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.field, ...shadow },
  expand: {
    position: 'absolute',
    top: 10,
    start: 10,
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
});
