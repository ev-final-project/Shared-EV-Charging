// מסך החיפוש: חלון מפה קטן (לחיצה פותחת את המפה במסך מלא) ומתחתיו העמדות הקרובות לפי טווחי מרחק.
import { router } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, Platform, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NotificationBell } from '@/components/NotificationBell';
import { StationMap } from '@/components/StationMap';
import { BandHeader, StationCard, findStyles as styles } from '@/components/stations/StationCards';
import { EmptyState, Icon, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import { DISTANCE_BANDS, distanceBand } from '@/lib/distance';
import { PublicStation } from '@/lib/publicStations';
import { Coords, MAX_RADIUS_KM, useNearbyStations } from '@/lib/useNearbyStations';

// כמה עמדות מציגים לכל היותר בכל טווח מרחק.
const PER_BAND = 10;

// המפה קיימת כרגע רק באתר. בטלפון (Expo Go) מוצגת רק הרשימה.
const MAP_AVAILABLE = Platform.OS === 'web';

// מחלק לטווחים (העמדות כבר ממוינות מהקרובה), ושומר עד PER_BAND בכל טווח.
function groupByBand(stations: PublicStation[]) {
  return DISTANCE_BANDS.map((band) => {
    const all = stations.filter((s) => distanceBand(s.distance_km) === band);
    return { band, total: all.length, data: all.slice(0, PER_BAND) };
  }).filter((section) => section.total > 0);
}

const openMap = (params?: { id: string; route: string }) => router.push({ pathname: '/map', params });

export default function FindScreen() {
  const { coords, stations, locating, loading, error, locate } = useNearbyStations();
  const sections = useMemo(() => groupByBand(stations), [stations]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>עמדות טעינה</Text>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { flex: 1 }]} accessibilityRole="header">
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
        <SectionList
          sections={sections}
          keyExtractor={(s) => String(s.id)}
          contentContainerStyle={styles.list}
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={
            <View style={{ gap: 12 }}>
              {MAP_AVAILABLE ? <MapPreview me={coords} stations={stations} /> : null}
              <Text style={styles.count}>
                {stations.length === 1 ? 'נמצאה עמדה אחת' : `נמצאו ${stations.length} עמדות`} עד {MAX_RADIUS_KM} ק״מ ממך
              </Text>
            </View>
          }
          renderSectionHeader={({ section }) => <BandHeader band={section.band} shown={section.data.length} total={section.total} />}
          ListEmptyComponent={
            <EmptyState
              icon={{ ios: 'bolt.slash', android: 'ev_station', web: 'ev_station' }}
              title="אין עמדות קרובות"
              text={error ?? `אין עמדות עד ${MAX_RADIUS_KM} ק״מ ממך. הנתונים הציבוריים מכסים כרגע את באר שבע.`}
            />
          }
          renderItem={({ item }) => (
            <StationCard
              station={item}
              onRoute={MAP_AVAILABLE ? () => openMap({ id: String(item.id), route: '1' }) : undefined}
            />
          )}
        />
      )}
    </SafeAreaView>
  );
}

// חלון מפה קטן ומטושטש. לחיצה פותחת את המפה במסך מלא.
function MapPreview({ me, stations }: { me: Coords; stations: PublicStation[] }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="פתיחת מפת העמדות במסך מלא"
      onPress={() => openMap()}
      style={({ pressed }) => [s.preview, pressed && { opacity: 0.9 }]}>
      <View pointerEvents="none" style={s.previewMap} aria-hidden>
        <StationMap me={me} stations={stations} selectedId={null} onSelect={() => {}} />
      </View>
      <View style={s.previewOverlay}>
        <View style={s.previewPill}>
          <Icon name={{ ios: 'map.fill', android: 'map', web: 'map' }} size={18} color="#fff" />
          <Text style={s.previewText}>פתיחת המפה</Text>
        </View>
      </View>
    </Pressable>
  );
}

const s = StyleSheet.create({
  preview: { height: 170, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.field, ...shadow },
  // טשטוש קל (באתר) כדי שיהיה ברור שזה חלון תצוגה ולא המפה עצמה.
  previewMap: { flex: 1, ...Platform.select({ web: { filter: 'blur(2px)', transform: [{ scale: 1.06 }] }, default: {} }) },
  previewOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primaryDark,
    borderRadius: radius.pill,
    paddingHorizontal: 18,
    minHeight: 44,
    ...shadow,
  },
  previewText: { color: '#fff', fontWeight: '700', fontSize: 15 },
});
