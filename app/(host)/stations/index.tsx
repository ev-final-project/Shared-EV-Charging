// העמדות שלי כמארח, עם כניסה להנחיות של כל עמדה (US-51, US-52).
import { router } from 'expo-router';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';

import { EmptyState, ListRow, Message, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import { useCached } from '@/lib/cache';
import { MyStation, StationStatus, listMyStations } from '@/lib/stations/stations';

const STATUS: Record<StationStatus, string> = { draft: 'טיוטה', active: 'פעילה', inactive: 'מושבתת', suspended: 'הושעתה על ידי האדמין' };

export default function MyStationsScreen() {
  const { data, error } = useCached<MyStation[]>('my-stations', listMyStations);
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ padding: 20, gap: 12, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
      <Message text={error} />
      {!data ? (
        error ? null : <ActivityIndicator color={colors.primary} />
      ) : data.length ? (
        data.map((st) => (
          <View key={st.id} style={{ backgroundColor: colors.card, borderRadius: radius.lg, overflow: 'hidden', ...shadow }}>
            <View style={{ padding: 16, paddingBottom: 4, gap: 4 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{st.name}</Text>
              <Text style={{ fontSize: 14, color: st.open_days ? colors.muted : colors.error }}>
                {st.area} · {STATUS[st.status]}
                {st.open_days ? ` · ${st.open_from.slice(0, 5)} עד ${st.open_to.slice(0, 5)}` : ' · סגורה עד שתגדירו שעות'}
              </Text>
            </View>
            <ListRow
              icon={{ ios: 'slider.horizontal.3', android: 'tune', web: 'tune' }}
              label="שעות והנחיות"
              onPress={() => router.push({ pathname: '/stations/[id]', params: { id: st.id } })}
            />
          </View>
        ))
      ) : (
        <EmptyState icon={{ ios: 'bolt.car', android: 'ev_station', web: 'ev_station' }} title="אין עמדות עדיין" text="העמדות שאתם מארחים יופיעו כאן." />
      )}
      <PrimaryButton title="הוספת עמדה" variant="outline" onPress={() => router.push('/stations/new')} />
    </ScrollView>
  );
}
