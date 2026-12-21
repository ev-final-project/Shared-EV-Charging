// רשימת הטעינות: לנהג ("ההזמנות שלי") ולבעלים ("היסטוריית טעינות"). הפעילות למעלה.
// לחיצה: בקשה פעילה של נהג פותחת את מסך הבקשה; כל השאר פותחים את פרטי הטעינה.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { EmptyState, Icon, Message, colors, radius, shadow } from '@/components/ui';
import { HistoryItem, chargeHistory } from '@/lib/charging/history';
import { ACTIVE_STATUSES, STATUS_LABEL, timeText } from '@/lib/charging/requests';
import { formatDuration } from '@/lib/maps/route';

const dateText = (iso: string) => new Date(iso).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', year: '2-digit' });

export function HistoryList({ asHost }: { asHost: boolean }) {
  const [list, setList] = useState<HistoryItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      chargeHistory(asHost)
        .then(setList)
        .catch((e) => setError(e.message));
    }, [asHost]),
  );

  if (!list) {
    return (
      <View style={[s.screen, { justifyContent: 'center', padding: 20 }]}>
        {error ? <Message text={error} /> : <ActivityIndicator color={colors.primary} />}
      </View>
    );
  }

  const open = (r: HistoryItem) => {
    if (!asHost && ACTIVE_STATUSES.includes(r.status)) router.push({ pathname: '/profile/request', params: { id: r.id } });
    else router.push({ pathname: '/profile/charge', params: { id: r.id } });
  };

  return (
    <FlatList
      style={s.screen}
      contentContainerStyle={s.content}
      data={list}
      keyExtractor={(r) => r.id}
      ListEmptyComponent={
        <EmptyState
          icon={{ ios: 'clock.arrow.circlepath', android: 'history', web: 'history' }}
          title={asHost ? 'עוד לא טענו אצלך' : 'אין טעינות עדיין'}
          text={
            asHost
              ? 'כאן יופיעו כל הבקשות לעמדות שלך: מי, מתי, כמה זמן, והצ׳אט.'
              : 'כאן יופיעו כל בקשות הטעינה שלכם, הפעילות והקודמות: איפה, מתי, כמה זמן, הבעלים והצ׳אט.'
          }
        />
      }
      renderItem={({ item: r }) => {
        const active = ACTIVE_STATUSES.includes(r.status);
        const who = r.other_name ? (asHost ? r.other_name : `אצל ${r.other_name}`) : null;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${r.station_name}, ${who ?? ''}, ${dateText(r.created_at)}, ${STATUS_LABEL[r.status]}`}
            onPress={() => open(r)}
            style={({ pressed }) => [s.card, active && s.active, pressed && { opacity: 0.85 }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Text style={s.name} numberOfLines={1}>
                {asHost ? (r.other_name ?? 'נהג/ת') : r.station_name}
              </Text>
              <View style={[s.badge, { backgroundColor: active ? colors.primarySoft : '#F2F4F7' }]}>
                <Text style={[s.badgeText, { color: active ? colors.primaryDark : '#475467' }]}>{STATUS_LABEL[r.status]}</Text>
              </View>
            </View>
            <Text style={s.meta}>
              {dateText(r.created_at)}
              {r.charging_at ? ` · ${timeText(r.charging_at)}` : r.window_start ? ` · ${timeText(r.window_start)}` : ''}
              {r.finished_at && r.charging_at ? `–${timeText(r.finished_at)}` : ''}
              {` · ${formatDuration(r.minutes_requested)}`}
              {asHost ? ` · ${r.station_name}` : who ? ` · ${who}` : ''}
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
