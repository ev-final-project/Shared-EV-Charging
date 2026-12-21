// טאב "אירוח": במקום מעבר בין מצב נהג למצב מארח. מציג את מה שמתאים למשתמש עכשיו:
// אימות זהות, סטטוס הבקשה מול האדמין, בקשה להפוך למארח, או העמדות שלי (US-08, US-10, US-51, US-96 עד US-99).
// לספק מאומת: העמדות שלי (מפה או רשימה), ובכותרת: היסטוריית טעינות וגלגל שיניים להגדרות התור.
import { Href, Tabs, router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { NotificationBell } from '@/components/NotificationBell';
import { ActiveChats } from '@/components/charging/ActiveChats';
import { HostStations } from '@/components/hosting/HostStations';

import { EmptyState, Icon, Message, PrimaryButton, Skeleton, colors, radius, shadow } from '@/components/ui';
import { useCached } from '@/lib/cache';
import { HostingStatus, VerificationRequest, getHostingStatus } from '@/lib/verification/verification';

type IconName = Parameters<typeof EmptyState>[0]['icon'];

type HostingView = {
  icon: IconName;
  title: string;
  text: string;
  reason?: string | null;
  action?: { title: string; href: Href };
  secondary?: { title: string; href: Href };
};

const ICONS = {
  id: { ios: 'person.text.rectangle', android: 'badge', web: 'badge' },
  wait: { ios: 'hourglass', android: 'hourglass_top', web: 'hourglass_top' },
  rejected: { ios: 'exclamationmark.circle', android: 'error', web: 'error' },
  home: { ios: 'house', android: 'home', web: 'home' },
  station: { ios: 'bolt.car', android: 'ev_station', web: 'ev_station' },
} satisfies Record<string, IconName>;

const dateText = (r: VerificationRequest) => new Date(r.created_at).toLocaleDateString('he-IL');

// מצב המשתמש -> מה מוצג. הסדר חשוב: קודם זהות, אחר כך אירוח.
function viewFor(s: HostingStatus): HostingView {
  const id = s.identityRequest;
  if (!s.identityVerified) {
    if (id?.status === 'pending')
      return { icon: ICONS.wait, title: 'הבקשה שלך אצל האדמין', text: `שלחת מסמך לאימות זהות ב-${dateText(id)}. נעדכן כאן כשתתקבל החלטה.` };
    if (id?.status === 'rejected')
      return {
        icon: ICONS.rejected,
        title: 'אימות הזהות נדחה',
        text: 'אפשר לתקן ולשלוח שוב.',
        reason: id.reason,
        action: { title: 'שליחה מחדש', href: '/verification/upload-id' },
      };
    return {
      icon: ICONS.id,
      title: 'רוצים לשתף את העמדה שלכם?',
      text: 'כדי לארח, קודם מאמתים זהות. מעלים צילום תעודה, והאדמין מאשר.',
      action: { title: 'אימות זהות', href: '/verification/upload-id' },
    };
  }
  if (!s.isHost) {
    const host = s.hostRequest;
    if (host?.status === 'pending')
      return { icon: ICONS.wait, title: 'בקשת האירוח אצל האדמין', text: `שלחת בקשה להפוך למארח ב-${dateText(host)}. נעדכן כאן כשתתקבל החלטה.` };
    if (host?.status === 'rejected')
      return {
        icon: ICONS.rejected,
        title: 'בקשת האירוח נדחתה',
        text: 'אפשר לתקן ולשלוח שוב.',
        reason: host.reason,
        action: { title: 'שליחה מחדש', href: '/verification/become-host' },
      };
    return {
      icon: ICONS.home,
      title: 'הזהות שלך מאומתת',
      text: 'רוצים לשתף את עמדת הטעינה שלכם? שולחים כתובת ותמונה של העמדה, והאדמין מאשר.',
      action: { title: 'בקשה להפוך למארח', href: '/verification/become-host' },
    };
  }
  return {
    icon: ICONS.station,
    title: 'אתם מארחים',
    text: 'כאן מנהלים את העמדות שלכם. בהמשך יופיעו כאן גם בקשות הזמנה.',
    action: { title: 'הוספת עמדה', href: '/stations/new' },
    secondary: { title: 'העמדות שלי', href: '/stations' },
  };
}

export default function HostingScreen() {
  // מוצג מיד ממה שכבר נטען, ומתרענן בכל כניסה לטאב כדי לראות החלטה חדשה של האדמין.
  const { data: status, error } = useCached<HostingStatus>('hosting', getHostingStatus);

  if (!status) {
    return (
      <View style={[s.content, { flex: 1, backgroundColor: colors.bg }]}>
        {error ? (
          <Message text={error} />
        ) : (
          <View style={[s.card, { alignItems: 'center', paddingVertical: 32 }]}>
            <Skeleton width={72} height={72} radius={24} />
            <Skeleton width={200} height={20} />
            <Skeleton width={260} height={14} />
            <Skeleton height={52} radius={14} style={{ marginTop: 8 }} />
          </View>
        )}
      </View>
    );
  }

  if (status.isHost) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <Tabs.Screen
          options={{
            headerRight: () => (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12 }}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="היסטוריית טעינות בעמדות שלי"
                  hitSlop={6}
                  onPress={() => router.push('/history')}
                  style={({ pressed }) => [{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
                  <Icon name={{ ios: 'clock.arrow.circlepath', android: 'history', web: 'history' }} size={22} color={colors.primaryDark} />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="הגדרות האירוח והתור"
                  hitSlop={6}
                  onPress={() => router.push('/settings')}
                  style={({ pressed }) => [{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.6 }]}>
                  <Icon name={{ ios: 'gearshape.fill', android: 'settings', web: 'settings' }} size={22} color={colors.primaryDark} />
                </Pressable>
                <NotificationBell />
              </View>
            ),
          }}
        />
        <ActiveChats />
        <HostStations />
      </View>
    );
  }

  const v = viewFor(status);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={s.content}>
      <ActiveChats />
      <View style={s.card}>
        <EmptyState icon={v.icon} title={v.title} text={v.text} />
        {v.reason ? (
          <View style={s.reason} accessibilityLiveRegion="polite">
            <Text style={s.reasonLabel}>סיבת הדחייה</Text>
            <Text style={s.reasonText}>{v.reason}</Text>
          </View>
        ) : null}
        {v.action ? <PrimaryButton title={v.action.title} onPress={() => router.push(v.action!.href)} /> : null}
        {v.secondary ? <PrimaryButton title={v.secondary.title} variant="outline" onPress={() => router.push(v.secondary!.href)} /> : null}
      </View>
      <Message text={error} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, padding: 24 },
  content: { padding: 20, gap: 12, width: '100%', maxWidth: 520, alignSelf: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 20, gap: 12, ...shadow },
  reason: { backgroundColor: '#FFF1F3', borderRadius: radius.sm, padding: 12, gap: 4 },
  reasonLabel: { fontSize: 13, fontWeight: '700', color: colors.error },
  reasonText: { fontSize: 15, color: colors.text },
});
