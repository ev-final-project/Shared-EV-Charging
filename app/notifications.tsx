// רשימת העדכונים (US-73): החדשים למעלה, לחיצה מסמנת כנקרא ופותחת את המסך של העדכון.
import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text, View } from 'react-native';

import { useNotifications } from '@/components/NotificationsProvider';
import { EmptyState, Icon, Message, colors, radius, shadow } from '@/components/ui';
import { AppNotification, listNotifications, markAllRead } from '@/lib/notifications';

const timeText = (iso: string) =>
  new Date(iso).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

export default function NotificationsScreen() {
  const { unread, open, refreshUnread } = useNotifications();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    listNotifications()
      .then(setItems)
      .catch((e) => setError(e.message));
  }, []);

  // טוענים מחדש בכל כניסה, וגם כשמגיע עדכון חדש בזמן שהמסך פתוח.
  useFocusEffect(useCallback(() => load(), [load, unread]));

  const readAll = async () => {
    try {
      await markAllRead();
      refreshUnread();
      load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const openItem = (n: AppNotification) => {
    open(n);
    setItems((list) => list?.map((x) => (x.id === n.id ? { ...x, read_at: x.read_at ?? new Date().toISOString() } : x)) ?? null);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: 'עדכונים',
          headerTintColor: colors.primaryDark,
          headerRight: () =>
            unread > 0 ? (
              <Pressable accessibilityRole="button" onPress={readAll} hitSlop={8} style={{ paddingHorizontal: 12 }}>
                <Text style={s.readAll}>סימון הכול כנקרא</Text>
              </Pressable>
            ) : null,
        }}
      />
      <Message text={error} />
      {items === null ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={colors.primary} />
      ) : (
        <FlatList
          data={items}
          keyExtractor={(n) => n.id}
          contentContainerStyle={items.length ? s.list : { flex: 1 }}
          ListEmptyComponent={
            <EmptyState
              icon={{ ios: 'bell', android: 'notifications', web: 'notifications' }}
              title="אין עדכונים"
              text="כאן יופיעו אישורים, דחיות ובקשות חדשות."
            />
          }
          renderItem={({ item }) => <Row n={item} onPress={() => openItem(item)} />}
        />
      )}
    </View>
  );
}

function Row({ n, onPress }: { n: AppNotification; onPress: () => void }) {
  const unread = !n.read_at;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${unread ? 'לא נקרא. ' : ''}${n.title}${n.body ? `. ${n.body}` : ''}`}
      onPress={onPress}
      style={({ pressed }) => [s.row, unread && s.rowUnread, pressed && { opacity: 0.85 }]}>
      <View style={[s.icon, n.important && { backgroundColor: colors.primaryDark }]}>
        <Icon
          name={{ ios: 'bell.fill', android: 'notifications', web: 'notifications' }}
          size={18}
          color={n.important ? '#fff' : colors.primaryDark}
        />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[s.title, unread && { fontWeight: '800' }]}>{n.title}</Text>
        {n.body ? <Text style={s.body}>{n.body}</Text> : null}
        <Text style={s.time}>{timeText(n.created_at)}</Text>
      </View>
      {unread ? <View style={s.dot} /> : null}
    </Pressable>
  );
}

const s = StyleSheet.create({
  list: { padding: 16, gap: 10, maxWidth: 560, width: '100%', alignSelf: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 14,
    ...shadow,
  },
  rowUnread: { borderStartWidth: 4, borderStartColor: colors.primary },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15, fontWeight: '600', color: colors.text },
  body: { fontSize: 14, color: colors.muted },
  time: { fontSize: 12, color: colors.muted, marginTop: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
  readAll: { color: colors.primaryDark, fontWeight: '700', fontSize: 15 },
});
