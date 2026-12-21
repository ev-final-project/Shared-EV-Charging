// חלון העדכונים שנפתח מהפעמון מעל המסך הנוכחי (US-73): רשימה, סימון כנקרא, והגדרות.
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useNotifications } from '@/components/NotificationsProvider';
import { NotifyLevelPicker } from '@/components/NotifyLevelPicker';
import { EmptyState, Icon, Message, colors, radius, shadow } from '@/components/ui';
import { AppNotification, listNotifications, markAllRead } from '@/lib/notifications';

const timeText = (iso: string) =>
  new Date(iso).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });

export function NotificationsPanel({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { unread, open, refreshUnread } = useNotifications();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState(false);

  // טוענים בכל פתיחה, וגם כשמגיע עדכון חדש בזמן שהחלון פתוח.
  useEffect(() => {
    if (!visible) return;
    listNotifications()
      .then(setItems)
      .catch((e) => setError(e.message));
  }, [visible, unread]);

  useEffect(() => {
    if (!visible) setSettings(false);
  }, [visible]);

  const readAll = async () => {
    try {
      await markAllRead();
      refreshUnread();
      setItems((list) => list?.map((x) => ({ ...x, read_at: x.read_at ?? new Date().toISOString() })) ?? null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const openItem = (n: AppNotification) => {
    onClose();
    open(n);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel="סגירת חלון העדכונים" onPress={onClose} style={s.backdrop} />
      <View pointerEvents="box-none" style={[s.wrap, { paddingTop: insets.top + 60 }]}>
        <View style={s.panel} accessibilityViewIsModal>
          <View style={s.head}>
            {settings ? (
              <IconButton label="חזרה לעדכונים" icon="back" onPress={() => setSettings(false)} />
            ) : null}
            <Text style={s.headTitle} accessibilityRole="header">
              {settings ? 'הגדרות עדכונים' : 'עדכונים'}
            </Text>
            {!settings && unread > 0 ? (
              <Pressable accessibilityRole="button" onPress={readAll} hitSlop={8}>
                <Text style={s.readAll}>סימון הכול כנקרא</Text>
              </Pressable>
            ) : null}
            {!settings ? <IconButton label="הגדרות עדכונים" icon="settings" onPress={() => setSettings(true)} /> : null}
            <IconButton label="סגירה" icon="close" onPress={onClose} />
          </View>
          <Message text={error} />
          {settings ? (
            <NotifyLevelPicker />
          ) : items === null ? (
            <ActivityIndicator style={{ marginVertical: 32 }} color={colors.primary} />
          ) : (
            <FlatList
              data={items}
              keyExtractor={(n) => n.id}
              style={s.list}
              contentContainerStyle={{ padding: 10, gap: 8 }}
              ListEmptyComponent={
                <EmptyState
                  icon={{ ios: 'bell', android: 'notifications', web: 'notifications' }}
                  title="אין עדכונים"
                  text="כאן יופיעו הזמנות, ביטולים ומקומות שהתפנו."
                />
              }
              renderItem={({ item }) => <Row n={item} onPress={() => openItem(item)} />}
            />
          )}
        </View>
      </View>
    </Modal>
  );
}

const ICONS = {
  close: { ios: 'xmark', android: 'close', web: 'close' },
  settings: { ios: 'gearshape', android: 'settings', web: 'settings' },
  back: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
} as const;

function IconButton({ label, icon, onPress }: { label: string; icon: keyof typeof ICONS; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={6} style={s.iconBtn}>
      <Icon name={ICONS[icon]} size={18} color={colors.muted} />
    </Pressable>
  );
}

function Row({ n, onPress }: { n: AppNotification; onPress: () => void }) {
  const unread = !n.read_at;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${unread ? 'לא נקרא. ' : ''}${n.title}${n.body ? `. ${n.body}` : ''}`}
      onPress={onPress}
      style={({ pressed }) => [s.row, unread && s.rowUnread, pressed && { backgroundColor: colors.field }]}>
      <View style={[s.icon, n.important && { backgroundColor: colors.primaryDark }]}>
        <Icon
          name={{ ios: 'bell.fill', android: 'notifications', web: 'notifications' }}
          size={16}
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
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(16,24,40,0.25)' },
  wrap: { flex: 1, paddingHorizontal: 12, alignItems: 'center' },
  panel: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '75%',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    overflow: 'hidden',
    ...shadow,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingStart: 16,
    paddingEnd: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headTitle: { flex: 1, fontSize: 17, fontWeight: '800', color: colors.text },
  readAll: { color: colors.primaryDark, fontWeight: '700', fontSize: 14 },
  iconBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  list: { flexGrow: 0 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: radius.md, padding: 10 },
  rowUnread: { backgroundColor: colors.primarySoft },
  icon: {
    width: 32,
    height: 32,
    borderRadius: radius.sm,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15, fontWeight: '600', color: colors.text },
  body: { fontSize: 14, color: colors.muted },
  time: { fontSize: 12, color: colors.muted, marginTop: 2 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primary },
});
