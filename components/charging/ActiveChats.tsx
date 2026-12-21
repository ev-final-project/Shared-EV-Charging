// שיחות פעילות בטאב "אירוח": כל בקשה שאושרה ועוד לא הסתיימה, כנהג או כבעלים. לחיצה פותחת את הצ'אט.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, colors, radius, shadow } from '@/components/ui';
import { ActiveChat, myActiveChats } from '@/lib/charging/chat';
import { STATUS_LABEL, subscribeToRequests } from '@/lib/charging/requests';

export function ActiveChats() {
  const [chats, setChats] = useState<ActiveChat[]>([]);

  const load = useCallback(() => {
    myActiveChats()
      .then(setChats)
      .catch(() => setChats([]));
  }, []);

  useFocusEffect(load);
  useEffect(() => subscribeToRequests(load), [load]);

  if (!chats.length) return null;
  return (
    <View style={s.wrap}>
      <Text style={s.title}>שיחות פעילות</Text>
      {chats.map((c) => (
        <Pressable
          key={c.id}
          accessibilityRole="button"
          accessibilityLabel={`צ׳אט: ${c.station?.name ?? ''}`}
          onPress={() => router.push({ pathname: '/chat', params: { id: c.id } })}
          style={({ pressed }) => [s.row, pressed && { opacity: 0.85 }]}>
          <View style={s.icon}>
            <Icon name={{ ios: 'bubble.left.and.bubble.right.fill', android: 'forum', web: 'forum' }} size={18} color="#fff" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.name} numberOfLines={1}>
              {c.station?.name ?? 'עמדה'} · {c.party === 'host' ? 'נהג/ת בעמדה שלך' : 'עם הבעלים'}
            </Text>
            <Text style={s.meta}>{STATUS_LABEL[c.status]}</Text>
          </View>
          <Icon name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }} size={16} color="#98A2B3" />
        </Pressable>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 12, gap: 8, maxWidth: 640, width: '100%', alignSelf: 'center' },
  title: { fontSize: 15, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.md, backgroundColor: colors.card, ...shadow },
  icon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'center' },
  name: { fontSize: 15, fontWeight: '800', color: colors.text },
  meta: { fontSize: 13, color: colors.muted },
});
