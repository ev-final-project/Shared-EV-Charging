// פעמון עם מונה עדכונים שלא נקראו (US-79). פותח את חלון העדכונים מעל המסך הנוכחי.
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { NotificationsPanel } from '@/components/NotificationsPanel';
import { useNotifications } from '@/components/NotificationsProvider';
import { Icon, colors, radius } from '@/components/ui';

export function NotificationBell() {
  const { unread } = useNotifications();
  const [open, setOpen] = useState(false);
  const label = unread === 0 ? 'עדכונים' : unread === 1 ? 'עדכונים, עדכון אחד חדש' : `עדכונים, ${unread} חדשים`;
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [s.btn, pressed && { opacity: 0.7 }]}>
        <Icon name={{ ios: 'bell.fill', android: 'notifications', web: 'notifications' }} size={20} color={colors.primaryDark} />
        {unread > 0 ? (
          <View style={s.badge}>
            <Text style={s.badgeText}>{unread > 9 ? '9+' : unread}</Text>
          </View>
        ) : null}
      </Pressable>
      <NotificationsPanel visible={open} onClose={() => setOpen(false)} />
    </>
  );
}

const s = StyleSheet.create({
  btn: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 4,
    end: 4,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.error,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 11, fontWeight: '800' },
});
