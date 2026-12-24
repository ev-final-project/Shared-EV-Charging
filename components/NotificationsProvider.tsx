// מקור אחד לעדכונים באפליקציה: מונה לא-נקראו, רמת העדכונים, והפופ-אפ שקופץ למעלה כשמגיע עדכון חדש.
import { Href, router } from 'expo-router';
import { ReactNode, createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, colors, radius, shadow } from '@/components/ui';
import {
  AppNotification,
  NotifyLevel,
  countUnread,
  markRead,
  shouldPopup,
  subscribeToNotifications,
} from '@/lib/notifications';
import { getMyProfile, updateMyProfile } from '@/lib/profile';
import { usePushPresence } from '@/lib/push';

type NotificationsContext = {
  unread: number;
  level: NotifyLevel;
  setLevel: (level: NotifyLevel) => Promise<void>;
  refreshUnread: () => void;
  open: (n: AppNotification) => void;
};

const Ctx = createContext<NotificationsContext>({
  unread: 0,
  level: 'all',
  setLevel: async () => {},
  refreshUnread: () => {},
  open: () => {},
});

export const useNotifications = () => useContext(Ctx);

const POPUP_MS = 5000;

export function NotificationsProvider({ userId, children }: { userId: string | null; children: ReactNode }) {
  const [unread, setUnread] = useState(0);
  const [level, setLevelState] = useState<NotifyLevel>('all');
  const [popup, setPopup] = useState<AppNotification | null>(null);
  const levelRef = useRef(level);
  levelRef.current = level;
  // כשהאפליקציה פתוחה במכשיר הזה, לא נשלח אליו push (העדכון קופץ כאן).
  usePushPresence(userId);

  const refreshUnread = useCallback(() => {
    countUnread().then(setUnread).catch(() => {});
  }, []);

  useEffect(() => {
    setUnread(0);
    setPopup(null);
    if (!userId) return;
    refreshUnread();
    getMyProfile()
      .then((p) => setLevelState(p.notify_level ?? 'all'))
      .catch(() => {});
    return subscribeToNotifications(userId, (n) => {
      setUnread((u) => u + 1);
      if (shouldPopup(n, levelRef.current)) setPopup(n);
    });
  }, [userId, refreshUnread]);

  const setLevel = useCallback(async (next: NotifyLevel) => {
    await updateMyProfile({ notify_level: next });
    setLevelState(next);
  }, []);

  // פתיחת עדכון: מסמן כנקרא ועובר למסך שלו.
  const open = useCallback(
    (n: AppNotification) => {
      setPopup(null);
      if (!n.read_at) markRead(n.id).then(refreshUnread).catch(() => {});
      if (n.link) router.push(n.link as Href);
    },
    [refreshUnread],
  );

  return (
    <Ctx.Provider value={{ unread, level, setLevel, refreshUnread, open }}>
      {children}
      {popup ? <Popup key={popup.id} n={popup} onOpen={() => open(popup)} onClose={() => setPopup(null)} /> : null}
    </Ctx.Provider>
  );
}

function Popup({ n, onOpen, onClose }: { n: AppNotification; onOpen: () => void; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const slide = useRef(new Animated.Value(-160)).current;
  const native = Platform.OS !== 'web';
  // ref: re-renders of the provider must not restart the timer.
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    Animated.spring(slide, { toValue: 0, useNativeDriver: native, friction: 8 }).start();
    const timer = setTimeout(() => {
      Animated.timing(slide, { toValue: -160, duration: 200, useNativeDriver: native }).start(() => closeRef.current());
    }, POPUP_MS);
    return () => clearTimeout(timer);
  }, [slide, native]);

  return (
    <Animated.View
      pointerEvents="box-none"
      style={[s.wrap, { top: insets.top + 8, transform: [{ translateY: slide }] }]}>
      <Pressable
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={`עדכון חדש: ${n.title}${n.body ? `. ${n.body}` : ''}`}
        onPress={onOpen}
        style={({ pressed }) => [s.card, pressed && { opacity: 0.9 }]}>
        <View style={[s.icon, n.important && { backgroundColor: colors.primaryDark }]}>
          <Icon
            name={{ ios: 'bell.fill', android: 'notifications', web: 'notifications' }}
            size={18}
            color={n.important ? '#fff' : colors.primaryDark}
          />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.title} numberOfLines={1}>
            {n.title}
          </Text>
          {n.body ? (
            <Text style={s.body} numberOfLines={2}>
              {n.body}
            </Text>
          ) : null}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="סגירת העדכון" onPress={onClose} hitSlop={10} style={s.close}>
          <Icon name={{ ios: 'xmark', android: 'close', web: 'close' }} size={16} color={colors.muted} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', start: 0, end: 0, paddingHorizontal: 12, alignItems: 'center', zIndex: 1000 },
  card: {
    width: '100%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: 12,
    paddingHorizontal: 14,
    ...shadow,
  },
  icon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 15, fontWeight: '700', color: colors.text },
  body: { fontSize: 14, color: colors.muted },
  close: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
});
