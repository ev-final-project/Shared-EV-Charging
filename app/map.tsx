// המפה במסך מלא: הממשק הראשי לניווט. בוחרים עמדה, רואים מסלול ויוצאים ל-Waze.
// מגיעים מחלון המפה במסך החיפוש, או מ"ניווט לעמדה" ברשימה (id ו-route=1).
import { useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { StationMap } from '@/components/StationMap';
import { BackButton } from '@/components/nav';
import { RouteCard, StationCard, findStyles } from '@/components/stations/StationCards';
import { StationFilters } from '@/components/stations/StationFilters';
import { EmptyState, Icon, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import { Route, computeRoute } from '@/lib/maps/route';
import { applyFilters, useFilters } from '@/lib/stations/nearby';
import { useNearbyStations } from '@/lib/useNearbyStations';

export default function MapScreen() {
  const params = useLocalSearchParams<{ id?: string; route?: string }>();
  const insets = useSafeAreaInsets();
  const { coords, stations: all, locating, loading, error, locate } = useNearbyStations();
  const filters = useFilters();
  const stations = useMemo(() => applyFilters(all, filters), [all, filters]);
  const [selectedId, setSelectedId] = useState<string | null>(params.id ?? null);
  const selected = stations.find((s) => s.id === selectedId) ?? null;
  // routing = ביקשו מסלול לעמדה שנבחרה.
  const [routing, setRouting] = useState(params.route === '1');
  const [route, setRoute] = useState<Route | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);

  // בחירה של עמדה אחרת (או ביטול) סוגרת את המסלול.
  const select = useCallback((id: string | null) => {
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
  }, [routing, selectedId, coords, selected !== null]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {coords ? (
        <StationMap me={coords} stations={stations} selectedId={selectedId} onSelect={select} routePath={routing ? route?.path ?? null : null} />
      ) : locating || loading ? (
        <View style={findStyles.center}>
          <ActivityIndicator color={colors.primary} />
          <Text style={findStyles.muted}>מאתרים את המיקום שלכם…</Text>
        </View>
      ) : (
        <View style={{ flex: 1, justifyContent: 'center' }}>
          <EmptyState
            icon={{ ios: 'location.slash', android: 'location_off', web: 'location_off' }}
            title="המיקום כבוי"
            text={error ?? 'צריך את המיקום שלכם כדי להציג עמדות קרובות.'}
          />
          <View style={{ paddingHorizontal: 24 }}>
            <PrimaryButton title="נסו שוב" onPress={locate} />
          </View>
        </View>
      )}

      {/* פס עליון צף: חזרה, כותרת ומיקום */}
      <View pointerEvents="box-none" style={[s.top, { top: insets.top + 10 }]}>
        <View style={s.circle}>
          <BackButton fallback="/" />
        </View>
        <View style={s.titlePill}>
          <Text style={s.title} accessibilityRole="header">
            מפת עמדות
          </Text>
        </View>
        <View style={{ flex: 1 }} />
        <Pressable accessibilityRole="button" accessibilityLabel="רענון המיקום שלי" onPress={locate} style={s.circle}>
          <Icon name={{ ios: 'location.fill', android: 'my_location', web: 'my_location' }} size={18} color={colors.primaryDark} />
        </Pressable>
      </View>
      <View style={[s.filters, { top: insets.top + 62 }]}>
        <StationFilters />
      </View>

      {selected ? (
        <View style={[findStyles.sheet, { bottom: insets.bottom + 12 }]} accessibilityLiveRegion="polite">
          <View style={findStyles.sheetInner}>
            {routing && selected.kind === 'public' ? (
              <RouteCard station={selected} route={route} error={routeError} onCancel={() => setRouting(false)} />
            ) : (
              <StationCard station={selected} onRoute={() => setRouting(true)} />
            )}
          </View>
        </View>
      ) : null}
    </View>
  );
}

const s = StyleSheet.create({
  top: { position: 'absolute', start: 12, end: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
  filters: { position: 'absolute', start: 0, end: 0 },
  circle: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadow,
  },
  titlePill: { backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: 16, height: 44, justifyContent: 'center', ...shadow },
  title: { fontSize: 16, fontWeight: '800', color: colors.text },
});
