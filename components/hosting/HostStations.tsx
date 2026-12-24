// "העמדות שלי" בטאב אירוח: רק העמדות של הספק, על המפה או כרשימה (מתג).
// לכל עמדה: מצב (פתוחה, סגורה, נהג בדרך), כמה ממתינים בתור, ניהול העמדה והתור.
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { MapMarker, StationMap } from '@/components/StationMap';
import { MapOrList, ViewToggle, mapBoxStyle } from '@/components/ViewToggle';
import { findStyles } from '@/components/stations/StationCards';
import { EmptyState, Icon, PrimaryButton, Skeleton, colors, radius, shadow } from '@/components/ui';
import { useCached } from '@/lib/cache';
import { subscribeToRequests } from '@/lib/charging/requests';
import { MyStation, myStations } from '@/lib/stations/hosting';

const MAP_AVAILABLE = Platform.OS === 'web';

// מצב העמדה במילים ובצבע.
export function stationState(st: MyStation): { text: string; color: string; soft: string } {
  if (st.status !== 'active') return { text: st.status === 'draft' ? 'טיוטה, לא פורסמה' : 'מושבתת', color: '#475467', soft: '#F2F4F7' };
  if (st.is_busy) return { text: 'נהג בדרך או מטעין', color: '#B45309', soft: '#FFF7ED' };
  if (!st.is_open) return { text: st.manual_state === 'closed' ? 'סגורה ידנית' : 'סגורה (לפי השעות)', color: '#475467', soft: '#F2F4F7' };
  // פתוחה, אבל נהגים לא יכולים לבקש עד שכל שאלות החובה בטופס נענו.
  if (!st.form_complete) return { text: 'פתוחה, אבל לא מקבלת בקשות: חסרות תשובות בטופס לנהגים', color: '#B45309', soft: '#FFF7ED' };
  return { text: st.manual_state === 'open' ? 'פתוחה ידנית' : 'פתוחה (לפי השעות)', color: colors.primaryDark, soft: colors.primarySoft };
}

export function HostStations() {
  const { data: stations, error, refresh } = useCached<MyStation[]>('my-stations', myStations);
  const [view, setView] = useState<MapOrList>(MAP_AVAILABLE ? 'map' : 'list');
  const [selected, setSelected] = useState<string | null>(null);

  // בקשה חדשה או שינוי בתור: מרעננים את המונים.
  useEffect(() => subscribeToRequests(() => refresh()), [refresh]);

  const markers = useMemo<MapMarker[]>(
    () =>
      (stations ?? [])
        .filter((st) => st.lat !== null && st.lng !== null)
        .map((st) => ({
          key: st.id,
          lat: st.lat!,
          lng: st.lng!,
          kind: 'private' as const,
          color: colors.primaryDark,
          locked: !st.is_open || st.status !== 'active',
          label: st.name,
        })),
    [stations],
  );
  const chosen = stations?.find((st) => st.id === selected) ?? null;

  return (
    <View style={{ flex: 1 }}>
      <View style={s.top}>
        <Text style={s.title} accessibilityRole="header">
          העמדות שלי
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/stations/new')}
          style={({ pressed }) => [s.add, pressed && { opacity: 0.8 }]}>
          <Icon name={{ ios: 'plus', android: 'add', web: 'add' }} size={18} color="#fff" />
          <Text style={s.addText}>הוספת עמדה</Text>
        </Pressable>
      </View>
      {MAP_AVAILABLE ? <ViewToggle value={view} onChange={setView} /> : null}

      {!stations ? (
        <View style={{ padding: 16, gap: 12 }}>
          {error ? <Text style={{ color: colors.error }}>{error}</Text> : [0, 1].map((i) => <Skeleton key={i} height={120} radius={20} />)}
        </View>
      ) : !stations.length ? (
        <View style={{ flex: 1, padding: 16 }}>
          <EmptyState
            icon={{ ios: 'bolt.car', android: 'ev_station', web: 'ev_station' }}
            title="עוד אין לך עמדות"
            text="מוסיפים עמדה עם הכתובת שלה מ-Google Maps, והיא מופיעה כאן ועל המפה של הנהגים."
          />
          <PrimaryButton title="הוספת עמדה" onPress={() => router.push('/stations/new')} />
        </View>
      ) : view === 'map' ? (
        <View style={mapBoxStyle.box}>
          <StationMap markers={markers} selectedKey={selected} onSelect={setSelected} fitMarkers />
          {chosen ? (
            <View style={mapBoxStyle.sheet}>
              <View style={findStyles.sheetInner}>
                <HostStationCard station={chosen} />
              </View>
            </View>
          ) : (
            <View pointerEvents="none" style={mapBoxStyle.pill}>
              <Text style={mapBoxStyle.pillText}>{stations.length === 1 ? 'עמדה אחת' : `${stations.length} עמדות`}</Text>
            </View>
          )}
        </View>
      ) : (
        <FlatList
          data={stations}
          keyExtractor={(st) => st.id}
          contentContainerStyle={{ padding: 16, paddingTop: 0, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center' }}
          renderItem={({ item }) => <HostStationCard station={item} />}
        />
      )}
    </View>
  );
}

function HostStationCard({ station: st }: { station: MyStation }) {
  const state = stationState(st);
  return (
    <View style={[findStyles.card, { borderStartWidth: 4, borderStartColor: state.color }]}>
      <View style={findStyles.cardTop}>
        <View style={[findStyles.bolt, { backgroundColor: state.color, borderRadius: 12 }]}>
          <Icon name={{ ios: 'house.fill', android: 'home', web: 'home' }} size={20} color="#fff" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={findStyles.cardTitle} numberOfLines={1}>
            {st.name}
          </Text>
          <Text style={findStyles.muted} numberOfLines={1}>
            {st.address ?? st.area}
          </Text>
        </View>
      </View>
      <View style={findStyles.badges}>
        <View style={[findStyles.badge, { backgroundColor: state.soft }]}>
          <Text style={[findStyles.badgeText, { color: state.color }]}>{state.text}</Text>
        </View>
        {!st.form_complete ? (
          <View style={[findStyles.badge, { backgroundColor: '#FEF3C7' }]}>
            <Text style={[findStyles.badgeText, { color: '#92400E' }]}>צריך למלא את הטופס</Text>
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/stations/[id]', params: { id: st.id } })}
          style={({ pressed }) => [findStyles.directions, { flex: 1 }, pressed && { opacity: 0.8 }]}>
          <Icon name={{ ios: 'slider.horizontal.3', android: 'tune', web: 'tune' }} size={18} color={colors.primaryDark} />
          <Text style={findStyles.directionsText}>ניהול העמדה</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/stations/queue', params: { id: st.id } })}
          style={({ pressed }) => [findStyles.routeBtn, { flex: 1 }, pressed && { opacity: 0.8 }]}>
          <Icon name={{ ios: 'person.3.fill', android: 'groups', web: 'groups' }} size={18} color="#fff" />
          <Text style={findStyles.routeBtnText}>{st.waiting ? `התור (${st.waiting})` : 'התור'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10 },
  title: { flex: 1, fontSize: 22, fontWeight: '800', color: colors.text },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 40,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.primaryDark,
    ...shadow,
  },
  addText: { color: '#fff', fontWeight: '700', fontSize: 14 },
});
