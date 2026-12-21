// המסך הראשי: מפת העמדות או רשימת העמדות (אחת מהן, מחליפים למעלה).
// המפה לא תופסת את כל המסך: היא בתוך המסך, בין הכותרת לסרגל הטאבים.
// עמדות ציבוריות (ברק): מסלול עם הזרם, ויציאה לדרך ב-Google Maps או ב-Waze.
// עמדות פרטיות של מארחים (בית): "בקשה לטעון", תור, ואישור הבעלים (US-103 עד US-109).
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { NotificationBell } from '@/components/NotificationBell';
import { MapMarker, StationMap } from '@/components/StationMap';
import { MapOrList, ViewToggle, mapBoxStyle } from '@/components/ViewToggle';
import { ActiveRequestBanner } from '@/components/charging/ActiveRequestBanner';
import { PrivateStationCard } from '@/components/charging/PrivateStationCard';
import { RequestChargeDialog } from '@/components/charging/RequestChargeDialog';
import { BandHeader, RouteCard, StationCard, findStyles } from '@/components/stations/StationCards';
import { EmptyState, Icon, PrimaryButton, colors } from '@/components/ui';
import { PrivateStation, canRequest } from '@/lib/charging/requests';
import { getNotifyNearby, updateMyArea } from '@/lib/push';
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

type Item = { kind: 'public'; key: string; station: PublicStation } | { kind: 'private'; key: string; station: PrivateStation };

const publicKey = (id: number) => `pub:${id}`;
const privateKey = (id: string) => `prv:${id}`;

// מחלק לטווחים (מהקרובה), ושומר עד PER_BAND בכל טווח. עמדות פרטיות קודמות בתוך כל טווח.
function groupByBand(items: Item[]) {
  return DISTANCE_BANDS.map((band) => {
    const all = items.filter((i) => distanceBand(i.station.distance_km) === band);
    return { band, total: all.length, data: all.slice(0, PER_BAND) };
  }).filter((section) => section.total > 0);
}

export default function FindScreen() {
  const { coords, stations, privateStations, locating, loading, error, locate, refreshPrivate } = useNearbyStations();
  const [view, setView] = useState<MapOrList>(MAP_AVAILABLE ? 'map' : 'list');

  // עמדות פרטיות משתנות (נפתחת, מתפנה): מרעננים בכל כניסה למסך.
  useFocusEffect(
    useCallback(() => {
      refreshPrivate();
    }, [refreshPrivate]),
  );

  // "עמדות פנויות לידי": מי שביקש, האזור המעוגל שלו מתעדכן כשהמיקום מתעדכן.
  useEffect(() => {
    if (!coords) return;
    getNotifyNearby().then((on) => {
      if (on) updateMyArea(coords.lat, coords.lng).catch(() => {});
    });
  }, [coords]);

  const items = useMemo<Item[]>(
    () =>
      [
        ...privateStations.map((st) => ({ kind: 'private' as const, key: privateKey(st.id), station: st })),
        ...stations.map((st) => ({ kind: 'public' as const, key: publicKey(st.id), station: st })),
      ].sort((a, b) => a.station.distance_km - b.station.distance_km),
    [stations, privateStations],
  );
  const sections = useMemo(() => groupByBand(items), [items]);

  const markers = useMemo<MapMarker[]>(
    () =>
      items.map((i) => ({
        key: i.key,
        lat: i.station.lat,
        lng: i.station.lng,
        kind: i.kind,
        color: distanceBand(i.station.distance_km).color,
        locked: i.kind === 'private' && !canRequest(i.station),
        label: `${i.station.name}, ${i.station.distance_km.toFixed(1)} ק״מ`,
      })),
    [items],
  );

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected = items.find((i) => i.key === selectedKey) ?? null;
  // routing = ביקשו מסלול לעמדה הציבורית שנבחרה.
  const [routing, setRouting] = useState(false);
  const [route, setRoute] = useState<Route | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);
  // העמדה הפרטית שמבקשים בה עכשיו (חלון הבקשה).
  const [requesting, setRequesting] = useState<PrivateStation | null>(null);

  // בחירה של עמדה אחרת (או ביטול) סוגרת את המסלול.
  const select = useCallback((key: string | null) => {
    setSelectedKey(key);
    setRouting(false);
  }, []);

  // מהרשימה: עוברים למפה ומציגים מסלול לעמדה.
  const routeTo = useCallback((id: number) => {
    setSelectedKey(publicKey(id));
    setRouting(true);
    setView('map');
  }, []);

  const routeTarget = selected?.kind === 'public' ? selected.station : null;
  useEffect(() => {
    setRoute(null);
    setRouteError(null);
    if (!routing || !routeTarget || !coords) return;
    const ctrl = new AbortController();
    computeRoute(coords, { lat: routeTarget.lat, lng: routeTarget.lng }, ctrl.signal)
      .then(setRoute)
      .catch((e) => {
        if (!ctrl.signal.aborted) setRouteError((e as Error).message);
      });
    return () => ctrl.abort();
    // routeTarget משתנה רק כשמחליפים עמדה, ואז routing כבר false.
  }, [routing, selectedKey, coords, routeTarget !== null]);

  const count = items.length;
  const countText = `${count === 1 ? 'עמדה אחת' : `${count} עמדות`} עד ${MAX_RADIUS_KM} ק״מ ממך`;

  const renderCard = (item: Item, onMap: boolean) =>
    item.kind === 'private' ? (
      <PrivateStationCard station={item.station} onRequest={() => setRequesting(item.station)} />
    ) : onMap ? (
      <StationCard station={item.station} onRoute={() => setRouting(true)} />
    ) : (
      <StationCard station={item.station} onRoute={MAP_AVAILABLE ? () => routeTo(item.station.id) : undefined} />
    );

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

      {MAP_AVAILABLE ? <ViewToggle value={view} onChange={setView} /> : null}
      <ActiveRequestBanner onChange={refreshPrivate} />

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
        <View style={mapBoxStyle.box}>
          <StationMap
            me={coords}
            markers={markers}
            selectedKey={selectedKey}
            onSelect={select}
            routePath={routing ? route?.path ?? null : null}
            bottomInset={SHEET_SPACE}
          />
          {selected ? null : (
            <View pointerEvents="none" style={mapBoxStyle.pill}>
              <Text style={mapBoxStyle.pillText}>{countText}</Text>
            </View>
          )}
          {selected ? (
            <View style={mapBoxStyle.sheet} accessibilityLiveRegion="polite">
              <View style={findStyles.sheetInner}>
                {routing && routeTarget ? (
                  <RouteCard station={routeTarget} route={route} error={routeError} onCancel={() => setRouting(false)} />
                ) : (
                  renderCard(selected, true)
                )}
              </View>
            </View>
          ) : null}
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(i) => i.key}
          contentContainerStyle={findStyles.list}
          stickySectionHeadersEnabled={false}
          ListHeaderComponent={count ? <Text style={findStyles.count}>נמצאו {countText}</Text> : undefined}
          renderSectionHeader={({ section }) => <BandHeader band={section.band} shown={section.data.length} total={section.total} />}
          ListEmptyComponent={
            <EmptyState
              icon={{ ios: 'bolt.slash', android: 'ev_station', web: 'ev_station' }}
              title="אין עמדות קרובות"
              text={error ?? `אין עמדות עד ${MAX_RADIUS_KM} ק״מ ממך. הנתונים הציבוריים מכסים כרגע את באר שבע.`}
            />
          }
          renderItem={({ item }) => renderCard(item, false)}
        />
      )}

      <RequestChargeDialog station={requesting} me={coords} onClose={() => setRequesting(null)} onSent={refreshPrivate} />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10 },
  title: { flex: 1, fontSize: 26, fontWeight: '800', color: colors.text, letterSpacing: -0.6 },
});
