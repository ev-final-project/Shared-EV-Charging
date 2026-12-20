import * as Location from 'expo-location';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NotificationBell } from '@/components/NotificationBell';
import { StationMap } from '@/components/StationMap';
import { EmptyState, Icon, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import { Band, DISTANCE_BANDS, distanceBand } from '@/lib/distance';
import { Route, computeRoute, formatDuration } from '@/lib/maps/route';
import { PublicStation, nearbyPublicStations } from '@/lib/publicStations';

type Coords = { lat: number; lng: number };

// עד כמה רחוק מחפשים עמדות.
const MAX_RADIUS_KM = 30;

// כמה עמדות מציגים לכל היותר בכל טווח מרחק.
const PER_BAND = 10;

// המפה היא התצוגה הראשית באתר. בטלפון עדיין אין מפה, ולכן שם רק רשימה.
const MAP_AVAILABLE = Platform.OS === 'web';
type ViewMode = 'map' | 'list';

// מחלק לטווחים (העמדות כבר ממוינות מהקרובה), ושומר עד PER_BAND בכל טווח.
function groupByBand(stations: PublicStation[]) {
  return DISTANCE_BANDS.map((band) => {
    const all = stations.filter((s) => distanceBand(s.distance_km) === band);
    return { band, total: all.length, data: all.slice(0, PER_BAND) };
  }).filter((section) => section.total > 0);
}

export default function FindScreen() {
  const [coords, setCoords] = useState<Coords | null>(null);
  const [stations, setStations] = useState<PublicStation[]>([]);
  const [locating, setLocating] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sections = useMemo(() => groupByBand(stations), [stations]);
  const [view, setView] = useState<ViewMode>(MAP_AVAILABLE ? 'map' : 'list');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = stations.find((s) => s.id === selectedId) ?? null;
  // ניווט: המסלול לעמדה שנבחרה (שלב 2). routing = ביקשו מסלול לעמדה הזו.
  const [routing, setRouting] = useState(false);
  const [route, setRoute] = useState<Route | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);

  // בחירה של עמדה אחרת (או ביטול) סוגרת את המסלול.
  const select = useCallback((id: number | null) => {
    setSelectedId(id);
    setRouting(false);
  }, []);

  useEffect(() => {
    setRoute(null);
    setRouteError(null);
    if (!routing || !selected || !coords) return;
    const ctrl = new AbortController();
    computeRoute(coords, { lat: selected.lat, lng: selected.lng }, ctrl.signal)
      .then(setRoute)
      .catch((e) => {
        if (!ctrl.signal.aborted) setRouteError((e as Error).message);
      });
    return () => ctrl.abort();
    // selected משתנה רק כשמחליפים עמדה, ואז routing כבר false.
  }, [routing, selectedId, coords]);

  const locate = useCallback(async () => {
    setError(null);
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('אשרו גישה למיקום כדי לראות עמדות לידכם.');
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
    nearbyPublicStations(coords.lat, coords.lng, MAX_RADIUS_KM)
      .then(setStations)
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [coords]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.header}>
        <Text style={styles.eyebrow}>עמדות טעינה</Text>
        <View style={styles.titleRow}>
          <Text style={styles.title} accessibilityRole="header">מצאו עמדת טעינה</Text>
          {MAP_AVAILABLE ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={view === 'map' ? 'מעבר לרשימה' : 'מעבר למפה'}
              onPress={() => setView(view === 'map' ? 'list' : 'map')}
              style={({ pressed }) => [styles.viewBtn, pressed && { opacity: 0.7 }]}>
              <Icon
                name={view === 'map' ? { ios: 'list.bullet', android: 'list', web: 'list' } : { ios: 'map', android: 'map', web: 'map' }}
                size={18}
                color={colors.primaryDark}
              />
              <Text style={styles.viewBtnText}>{view === 'map' ? 'רשימה' : 'מפה'}</Text>
            </Pressable>
          ) : null}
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
      ) : view === 'map' ? (
        <View style={{ flex: 1 }}>
          <StationMap
            me={coords}
            stations={stations}
            selectedId={selectedId}
            onSelect={select}
            routePath={routing ? route?.path ?? null : null}
          />
          {selected ? (
            <View style={styles.sheet} accessibilityLiveRegion="polite">
              <View style={styles.sheetInner}>
                {routing ? (
                  <RouteCard station={selected} route={route} error={routeError} onCancel={() => setRouting(false)} />
                ) : (
                  <StationCard station={selected} onRoute={() => setRouting(true)} />
                )}
              </View>
            </View>
          ) : null}
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(s) => String(s.id)}
          contentContainerStyle={styles.list}
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={
            <Text style={styles.count}>
              {stations.length === 1 ? 'נמצאה עמדה אחת' : `נמצאו ${stations.length} עמדות`} עד {MAX_RADIUS_KM} ק״מ ממך
            </Text>
          }
          renderSectionHeader={({ section }) => <BandHeader band={section.band} shown={section.data.length} total={section.total} />}
          ListEmptyComponent={
            <EmptyState
              icon={{ ios: 'bolt.slash', android: 'ev_station', web: 'ev_station' }}
              title="אין עמדות קרובות"
              text={error ?? `אין עמדות עד ${MAX_RADIUS_KM} ק״מ ממך. הנתונים הציבוריים מכסים כרגע את באר שבע.`}
            />
          }
          renderItem={({ item }) => <StationCard station={item} />}
        />
      )}
    </SafeAreaView>
  );
}

// US-115: ניווט ב-Waze.
const wazeUrl = (s: PublicStation) => `https://waze.com/ul?ll=${s.lat},${s.lng}&navigate=yes`;

// onRoute: במפה, הכפתור הראשי מציג את המסלול עם הזרם. ברשימה אין מפה, ולכן ישר Waze.
function StationCard({ station: s, onRoute }: { station: PublicStation; onRoute?: () => void }) {
  const band = distanceBand(s.distance_km);
  return (
    <View style={[styles.card, { borderStartWidth: 4, borderStartColor: band.color }]}>
      <View style={styles.cardTop}>
        <View style={styles.bolt}>
          <Icon name={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }} size={20} color="#fff" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.cardTitle} numberOfLines={2}>
            {s.name}
          </Text>
        </View>
        <View style={[styles.distance, { backgroundColor: band.soft }]}>
          <Text style={[styles.distanceText, { color: band.color }]}>{s.distance_km.toFixed(1)} ק״מ</Text>
        </View>
      </View>
      <View style={styles.badges}>
        {s.fast_points > 0 ? <Badge label={`${s.fast_points} מהירות`} fast /> : null}
        {s.slow_points > 0 ? <Badge label={`${s.slow_points} רגילות`} /> : null}
        <Text style={[styles.muted, { marginStart: 'auto' }]}>{s.operator}</Text>
      </View>
      {onRoute ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`הצגת מסלול אל ${s.name}`}
          onPress={onRoute}
          style={({ pressed }) => [styles.routeBtn, pressed && { opacity: 0.8 }]}>
          <Icon name={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }} size={18} color="#fff" />
          <Text style={styles.routeBtnText}>ניווט לעמדה</Text>
        </Pressable>
      ) : (
        <WazeButton station={s} />
      )}
    </View>
  );
}

function WazeButton({ station: s, primary }: { station: PublicStation; primary?: boolean }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`נסיעה ב-Waze אל ${s.name}`}
      onPress={() => Linking.openURL(wazeUrl(s))}
      style={({ pressed }) => [primary ? styles.routeBtn : styles.directions, { flex: 1 }, pressed && { opacity: 0.8 }]}>
      <Icon
        name={{ ios: 'arrow.triangle.turn.up.right.diamond.fill', android: 'directions', web: 'directions' }}
        size={18}
        color={primary ? '#fff' : colors.primaryDark}
      />
      <Text style={primary ? styles.routeBtnText : styles.directionsText}>{primary ? 'נסיעה ב-Waze' : 'ניווט ב-Waze'}</Text>
    </Pressable>
  );
}

// הכרטיס בזמן ניווט: מרחק וזמן בכביש, Waze, וביטול.
function RouteCard({
  station: s,
  route,
  error,
  onCancel,
}: {
  station: PublicStation;
  route: Route | null;
  error: string | null;
  onCancel: () => void;
}) {
  return (
    <View style={[styles.card, { borderStartWidth: 4, borderStartColor: colors.primaryDark }]}>
      <Text style={styles.cardTitle} numberOfLines={1}>
        {s.name}
      </Text>
      {route ? (
        <View style={styles.routeStats}>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{formatDuration(route.minutes)}</Text>
            <Text style={styles.muted}>זמן נסיעה</Text>
          </View>
          <View style={styles.stat}>
            <Text style={styles.statValue}>{route.distanceKm.toFixed(1)} ק״מ</Text>
            <Text style={styles.muted}>בכביש</Text>
          </View>
        </View>
      ) : error ? (
        <Text style={styles.routeError} accessibilityRole="alert">
          {error}
        </Text>
      ) : (
        <View style={styles.routeLoading}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.muted}>מחשבים מסלול…</Text>
        </View>
      )}
      <View style={styles.routeActions}>
        <WazeButton station={s} primary />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ביטול הניווט"
          onPress={onCancel}
          style={({ pressed }) => [styles.cancelBtn, pressed && { opacity: 0.7 }]}>
          <Text style={styles.cancelText}>ביטול</Text>
        </Pressable>
      </View>
    </View>
  );
}

function BandHeader({ band, shown, total }: { band: Band; shown: number; total: number }) {
  return (
    <View style={styles.bandHeader} accessibilityRole="header">
      <View style={[styles.bandDot, { backgroundColor: band.color }]} />
      <Text style={styles.bandTitle}>
        <Text style={{ color: band.color }}>{band.label}</Text> - {band.note}
      </Text>
      <Text style={styles.bandCount}>{shown < total ? `${shown} הקרובות מתוך ${total}` : total === 1 ? 'עמדה אחת' : `${total} עמדות`}</Text>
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
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  viewBtn: {
    marginStart: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  viewBtnText: { color: colors.primaryDark, fontWeight: '700', fontSize: 15 },
  sheet: { position: 'absolute', start: 0, end: 0, bottom: 12, paddingHorizontal: 12, alignItems: 'center' },
  sheetInner: { width: '100%', maxWidth: 520 },
  locateBtn: {
    width: 44,
    height: 44,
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
  bandHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  bandDot: { width: 10, height: 10, borderRadius: radius.pill },
  bandTitle: { flexShrink: 1, fontSize: 15, fontWeight: '800', color: colors.text },
  bandCount: { marginStart: 'auto', fontSize: 13, fontWeight: '500', color: colors.muted },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  badge: { backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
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
  routeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primaryDark,
    borderRadius: radius.md,
    minHeight: 44,
    paddingVertical: 11,
  },
  routeBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  routeStats: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, backgroundColor: colors.primarySoft, borderRadius: radius.md, paddingVertical: 10, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 20, fontWeight: '800', color: colors.primaryDark },
  routeLoading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 },
  routeError: { color: '#BE123C', fontSize: 14, fontWeight: '600' },
  routeActions: { flexDirection: 'row', gap: 8 },
  cancelBtn: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { color: colors.text, fontWeight: '700', fontSize: 15 },
});
