// ההזמנות שלי: נכנסים מהפרופיל (שורה "ההזמנות שלי"), לא מסרגל הטאבים.
// כל בקשות הטעינה שלי, הפעילה למעלה ואחריה הקודמות: עמדה, תאריך, זמן טעינה, חלון הגעה וסטטוס (US-33 עד US-36).
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { EmptyState, Icon, Message, colors, radius, shadow } from '@/components/ui';
import { ACTIVE_STATUSES, ChargeRequest, STATUS_LABEL, myRequests, timeText } from '@/lib/charging/requests';
import { formatDuration } from '@/lib/maps/route';

const dateText = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' });

export default function MyBookingsScreen() {
  const [list, setList] = useState<ChargeRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      myRequests()
        .then(setList)
        .catch((e) => setError(e.message));
    }, []),
  );

  if (!list) {
    return <View style={[s.screen, { justifyContent: 'center', padding: 20 }]}>{error ? <Message text={error} /> : <ActivityIndicator color={colors.primary} />}</View>;
  }

  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={s.content}
      data={list}
      keyExtractor={(r) => r.id}
      ListEmptyComponent={
        <EmptyState
          icon={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }}
          title="אין הזמנות עדיין"
          text="כאן יופיעו כל בקשות הטעינה שלכם, הפעילות והקודמות: העמדה, התאריך, זמן הטעינה, חלון ההגעה והסטטוס."
        />
      }
      renderItem={({ item: r }) => {
        const active = ACTIVE_STATUSES.includes(r.status);
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${r.station?.name ?? 'עמדה'}, ${STATUS_LABEL[r.status]}`}
            onPress={() => router.push({ pathname: '/profile/request', params: { id: r.id } })}
            style={({ pressed }) => [s.card, active && s.active, pressed && { opacity: 0.85 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={s.name} numberOfLines={1}>
                {r.station?.name ?? 'עמדה שנמחקה'}
              </Text>
              <View style={[s.badge, active ? { backgroundColor: colors.primarySoft } : { backgroundColor: '#F2F4F7' }]}>
                <Text style={[s.badgeText, { color: active ? colors.primaryDark : '#475467' }]}>{STATUS_LABEL[r.status]}</Text>
              </View>
            </View>
            <Text style={s.meta}>
              {dateText(r.created_at)} · {formatDuration(r.minutes_requested)} טעינה
              {r.window_start && r.window_end ? ` · חלון ${timeText(r.window_start)}–${timeText(r.window_end)}` : ''}
              {r.station ? ` · ${r.station.price_per_hour} ש״ח לשעה` : ''}
            </Text>
            <View style={{ position: 'absolute', end: 12, bottom: 14 }}>
              <Icon name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }} size={16} color="#98A2B3" />
            </View>
          </Pressable>
        );
      }}
    />
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { flexGrow: 1, padding: 16, gap: 10, maxWidth: 520, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, paddingEnd: 32, gap: 6, ...shadow },
  active: { borderWidth: 1, borderColor: colors.primary },
  name: { flex: 1, fontSize: 16, fontWeight: '800', color: colors.text },
  badge: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  meta: { fontSize: 13, color: colors.muted },
});
