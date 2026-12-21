// המסך הראשי: מפת העמדות או רשימת העמדות (אחת מהן, מחליפים למעלה).
// המפה לא תופסת את כל המסך: היא בתוך המסך, בין הכותרת לסרגל הטאבים.
// במפה: בוחרים עמדה, רואים מסלול עם הזרם, ויוצאים לדרך ב-Google Maps.
// ברשימה: העמדות הקרובות לפי טווחי מרחק; "ניווט לעמדה" עובר למפה ומציג את המסלול.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NotificationBell } from '@/components/NotificationBell';
import { StationMap } from '@/components/StationMap';
import { BandHeader, RouteCard, StationCard, findStyles } from '@/components/stations/StationCards';
import { EmptyState, Icon, IconName, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import { DISTANCE_BANDS, distanceBand } from '@/lib/distance';
import { Route, computeRoute } from '@/lib/maps/route';
import { PublicStation } from '@/lib/publicStations';
import { MAX_RADIUS_KM, useNearbyStations } from '@/lib/useNearbyStations';

// כמה עמדות מציגים לכל היותר בכל טווח מרחק.
const PER_BAND = 10;

// המפה קיימת כרגע רק באתר. בטלפון (Expo Go) מוצגת רק הרשימה, בלי מתג.
const MAP_AVAILABLE = Platform.OS === 'web';

// מקום למסלול מעל הכרטיס שבתחתית המפה.
const SHEET_SPACE = 230;

type View_ = 'map' | 'list';

// מחלק לטווחים (העמדות כבר ממוינות מהקרובה), ושומר עד PER_BAND בכל טווח.
function groupByBand(stations: PublicStation[]) {
  return DISTANCE_BANDS.map((band) => {
    const all = stations.filter((s) => distanceBand(s.distance_km) === band);
    return { band, total: all.length, data: all.slice(0, PER_BAND) };
  }).filter((section) => section.total > 0);
}

export default function FindScreen() {
  const { coords, stations, locating, loading, error, locate } = useNearbyStations();
  const sections = useMemo(() => groupByBand(stations), [stations]);
  const [view, setView] = useState<View_>(MAP_AVAILABLE ? 'map' : 'list');

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = stations.find((s) => s.id === selectedId) ?? null;
  // routing = ביקשו מסלול לעמדה שנבחרה.
  const [routing, setRouting] = useState(false);
  const [route, setRoute] = useState<Route | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);

  // בחירה של עמדה אחרת (או ביטול) סוגרת את המסלול.
  const select = useCallback((id: number | null) => {
    setSelectedId(id);
    setRouting(false);
  }, []);

  // מהרשימה: עוברים למפה ומציגים מסלול לעמדה.
  const routeTo = useCallback((id: number) => {
    setSelectedId(id);
    setRouting(true);
    setView('map');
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
  }, [routing, selectedId, coords, selected !== null]);

  const countText = `${stations.length === 1 ? 'עמדה אחת' : `${stations.length} עמדות`} עד ${MAX_RADIUS_KM} ק״מ ממך`;

  return (
    <SafeAreaView style={findStyles.screen} edges={['top']}>
      <View style={s.header}>
        <Text style={s.title} accessibilityRole="header">
          מצאו עמדת טעינה
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="רענון המיקום שלי" onPress={locate} style={findStyles.locateBtn}>
          <Icon name={{ ios: 'location.fill', android: 'my_location', web: 'my_location' }} size={18} color={colors.primaryDark} />
        </Pressable>
        <NotificationBell />
      </View>

      {MAP_AVAILABLE ? (
        <View style={s.toggleWrap}>
          <View style={s.toggle} accessibilityRole="tablist">
            <ToggleButton label="מפה" icon={{ ios: 'map.fill', android: 'map', web: 'map' }} active={view === 'map'} onPress={() => setView('map')} />
            <ToggleButton
              label="רשימה"
              icon={{ ios: 'list.bullet', android: 'list', web: 'list' }}
              active={view === 'list'}
              onPress={() => setView('list')}
            />
          </View>
        </View>
      ) : null}

      {locating || loading ? (
        <View style={findStyles.center}>
          <ActivityIndicator color={colors.primary} />
          <Text style={findStyles.muted}>{locating ? 'מאתרים את המיקום שלכם…' : 'טוענים עמדות…'}</Text>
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
        <View style={s.mapBox}>
          <StationMap
            me={coords}
            stations={stations}
            selectedId={selectedId}
            onSelect={select}
            routePath={routing ? route?.path ?? null : null}
            bottomInset={SHEET_SPACE}
          />
          {selected ? null : (
            <View pointerEvents="none" style={s.countPill}>
              <Text style={s.countText}>{countText}</Text>
            </View>
          )}
          {selected ? (
            <View style={s.sheet} accessibilityLiveRegion="polite">
              <View style={findStyles.sheetInner}>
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
          keyExtractor={(st) => String(st.id)}
          contentContainerStyle={findStyles.list}
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={stations.length ? <Text style={findStyles.count}>נמצאו {countText}</Text> : undefined}
          renderSectionHeader={({ section }) => <BandHeader band={section.band} shown={section.data.length} total={section.total} />}
          ListEmptyComponent={
            <EmptyState
              icon={{ ios: 'bolt.slash', android: 'ev_station', web: 'ev_station' }}
              title="אין עמדות קרובות"
              text={error ?? `אין עמדות עד ${MAX_RADIUS_KM} ק״מ ממך. הנתונים הציבוריים מכסים כרגע את באר שבע.`}
            />
          }
          renderItem={({ item }) => <StationCard station={item} onRoute={MAP_AVAILABLE ? () => routeTo(item.id) : undefined} />}
        />
      )}
    </SafeAreaView>
  );
}

// כפתור במתג מפה/רשימה.
function ToggleButton({ label, icon, active, onPress }: { label: string; icon: IconName; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[s.toggleBtn, active && s.toggleBtnActive]}>
      <Icon name={icon} size={18} color={active ? colors.primaryDark : colors.muted} />
      <Text style={[s.toggleText, active && { color: colors.primaryDark }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10 },
  title: { flex: 1, fontSize: 26, fontWeight: '800', color: colors.text, letterSpacing: -0.6 },
  toggleWrap: { paddingHorizontal: 16, paddingBottom: 12, alignItems: 'center' },
  toggle: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 640,
    backgroundColor: colors.field,
    borderRadius: radius.pill,
    padding: 4,
    gap: 4,
  },
  toggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    borderRadius: radius.pill,
  },
  toggleBtnActive: { backgroundColor: colors.card, ...shadow },
  toggleText: { fontSize: 15, fontWeight: '700', color: colors.muted },
  mapBox: {
    flex: 1,
    marginHorizontal: 12,
    marginBottom: 12,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.border,
  },
  countPill: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
    ...shadow,
  },
  countText: { fontSize: 13, fontWeight: '700', color: colors.text },
  sheet: { position: 'absolute', start: 10, end: 10, bottom: 10, alignItems: 'center' },
});
