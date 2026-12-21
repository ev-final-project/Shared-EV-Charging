// כרטיס הזמנה והרשימה שלו, לנהג ולמארח: סטטוס, מקום בתור, יצירת קשר, הגעה וסיום
// (US-33 עד US-39, US-42, US-58 עד US-65, US-102, US-104, US-106, US-107, US-110).
import { ReactNode, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { useNotifications } from '@/components/NotificationsProvider';
import { Icon, Message, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import {
  Booking,
  BookingStatus,
  arriveBooking,
  askExtension,
  cancelBooking,
  dayText,
  finishBooking,
  grantExtension,
  isOpen,
  listBookings,
  rejectBooking,
  timeText,
  whatsappUrl,
} from '@/lib/bookings/bookings';
import { useCached } from '@/lib/cache';
import { formatDuration } from '@/lib/maps/route';

const HISTORY_SHOWN = 10;

const STATUS: Record<BookingStatus, { label: string; color: string; soft: string }> = {
  pending: { label: 'בתור', color: '#92400E', soft: '#FEF3C7' },
  approved: { label: 'מאושרת', color: colors.primaryDark, soft: colors.primarySoft },
  arrived: { label: 'טעינה פעילה', color: '#1D4ED8', soft: '#EFF6FF' },
  completed: { label: 'הסתיימה', color: colors.text, soft: colors.field },
  rejected: { label: 'הוצאת מהתור', color: colors.error, soft: '#FFF1F3' },
  cancelled: { label: 'בוטלה', color: colors.text, soft: colors.field },
  expired: { label: 'לא התקיימה', color: colors.text, soft: colors.field },
};

// כל ההזמנות של צד אחד: מאושרות, תור והיסטוריה.
export function BookingList({ asHost, empty }: { asHost: boolean; empty: ReactNode }) {
  const { data, error, refresh } = useCached<Booking[]>(asHost ? 'bookings:host' : 'bookings:driver', () => listBookings(asHost));
  // עדכון חדש (הזמנה, מקום שהתפנה, ביטול) מרענן את הרשימה בזמן אמת.
  const { unread } = useNotifications();
  useEffect(() => {
    if (unread) refresh();
  }, [unread, refresh]);

  if (!data) return error ? <Message text={error} /> : <ActivityIndicator color={colors.primary} style={{ padding: 32 }} />;
  if (!data.length) return <>{empty}</>;

  const byStart = (a: Booking, b: Booking) => a.starts_at.localeCompare(b.starts_at);
  const pending = data.filter((b) => b.status === 'pending').sort(asHost ? (a, b) => b.score! - a.score! : byStart);
  const active = data.filter((b) => b.status === 'approved' || b.status === 'arrived').sort(byStart);
  const history = data.filter((b) => !isOpen(b)).slice(0, HISTORY_SHOWN);
  const groups = [
    { title: 'הזמנות מאושרות', items: active },
    { title: asHost ? 'ממתינים בתור' : 'התורים שלי', items: pending },
    { title: 'היסטוריה', items: history },
  ];

  return (
    <View style={{ gap: 12 }}>
      <Message text={error} />
      {groups.map(({ title, items }) =>
        items.length ? (
          <View key={title} style={{ gap: 12 }}>
            <Text style={s.group} accessibilityRole="header">
              {title} ({items.length})
            </Text>
            {items.map((b) => (
              <BookingCard key={b.id} booking={b} asHost={asHost} onChanged={refresh} />
            ))}
          </View>
        ) : null,
      )}
    </View>
  );
}

function BookingCard({ booking: b, asHost, onChanged }: { booking: Booking; asHost: boolean; onChanged: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const status = STATUS[b.status];

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    }
    await onChanged(); // גם אחרי שגיאה: ייתכן שהצד השני שינה משהו
    setBusy(false);
    setConfirming(false);
  }

  const started = new Date(b.starts_at) <= new Date();
  const canCancel = b.status === 'approved' || (b.status === 'pending' && !asHost);
  const cancelLabel =
    b.status === 'pending' ? 'יציאה מהתור' : asHost && started ? 'הנהג לא הגיע, לפנות את המקום' : 'ביטול ההזמנה';

  return (
    <View style={s.card}>
      <View style={s.row}>
        <Text style={s.title} numberOfLines={2}>
          {b.station_name}
        </Text>
        <View style={[s.badge, { backgroundColor: status.soft }]}>
          <Text style={[s.badgeText, { color: status.color }]}>{asHost && b.status === 'rejected' ? 'הוצא מהתור' : status.label}</Text>
        </View>
      </View>

      <Text style={s.when}>
        {dayText(b.starts_at)}, {timeText(b.starts_at)} עד {timeText(b.ends_at)}
      </Text>
      <Text style={s.muted}>
        {formatDuration(b.minutes)} · {b.total_price} ₪ · {asHost ? 'נהג' : 'מארח'}: {b.person_name}
      </Text>
      {asHost && b.status === 'pending' ? (
        <Text style={s.score}>
          ציון {b.score} · מקום {b.queue_place} בתור · {b.distance_km!.toFixed(1)} ק״מ מהעמדה
        </Text>
      ) : null}
      {b.note ? <Text style={s.note}>״{b.note}״</Text> : null}
      {b.status === 'pending' ? (
        <Text style={s.muted}>
          {asHost
            ? 'כשהזמן יתפנה, הראשון בתור ייכנס אוטומטית.'
            : `מקומך בתור: ${b.queue_place}. אם הזמן יתפנה כשתורך הגיע, הוא יאושר לך אוטומטית, והכתובת והטלפון יופיעו כאן.`}
        </Text>
      ) : null}

      {b.address ? (
        <View style={s.contact}>
          {asHost ? null : (
            <Text style={s.address} selectable>
              {b.address}
            </Text>
          )}
          <Text style={s.muted} selectable>
            {b.person_name}, {b.person_phone}
          </Text>
          <View style={s.links}>
            <LinkButton label="חיוג" icon={{ ios: 'phone.fill', android: 'call', web: 'call' }} url={`tel:${b.person_phone}`} />
            <LinkButton label="WhatsApp" icon={{ ios: 'message.fill', android: 'chat', web: 'chat' }} url={whatsappUrl(b.person_phone ?? '')} />
            {asHost ? null : (
              <LinkButton
                label="Waze"
                icon={{ ios: 'arrow.triangle.turn.up.right.diamond.fill', android: 'directions', web: 'directions' }}
                url={`https://waze.com/ul?ll=${b.lat},${b.lng}&navigate=yes`}
              />
            )}
          </View>
        </View>
      ) : null}

      {b.status === 'approved' && b.arrive_by ? (
        <Text style={s.muted}>
          {asHost
            ? `${b.extension_asked ? 'הנהג מאחר ומבקש עוד 15 דקות. ' : ''}המקום שמור לו עד ${timeText(b.arrive_by)}.`
            : `${b.extension_asked ? 'ביקשת הארכה, מחכים למארח. ' : ''}סמנו ״הגעתי״ עד ${timeText(b.arrive_by)}. אחר כך המקום יעבור לבא בתור, אם יש.`}
        </Text>
      ) : null}

      <Message text={error} />
      {asHost && b.status === 'approved' && (b.extension_asked || started) ? (
        <PrimaryButton title="לתת עוד 15 דקות" loading={busy} onPress={() => run(() => grantExtension(b.id))} />
      ) : null}
      {asHost && b.status === 'pending' ? (
        <PrimaryButton title="הוצאה מהתור" variant="outline" loading={busy} onPress={() => run(() => rejectBooking(b.id))} />
      ) : null}
      {!asHost && b.status === 'approved' ? <PrimaryButton title="הגעתי" loading={busy} onPress={() => run(() => arriveBooking(b.id))} /> : null}
      {!asHost && b.status === 'approved' && !b.extension_asked ? (
        <PrimaryButton title="אאחר, לבקש עוד 15 דקות" variant="outline" loading={busy} onPress={() => run(() => askExtension(b.id))} />
      ) : null}
      {b.status === 'arrived' ? (
        <PrimaryButton title={asHost ? 'הטעינה הסתיימה' : 'סיימתי לטעון'} loading={busy} onPress={() => run(() => finishBooking(b.id))} />
      ) : null}
      {canCancel && !confirming ? <PrimaryButton title={cancelLabel} variant="outline" loading={busy} onPress={() => setConfirming(true)} /> : null}
      {canCancel && confirming ? (
        <View style={s.links}>
          <View style={{ flex: 1 }}>
            <PrimaryButton title="כן, לבטל" loading={busy} onPress={() => run(() => cancelBooking(b.id))} />
          </View>
          <View style={{ flex: 1 }}>
            <PrimaryButton title="להשאיר" variant="outline" loading={busy} onPress={() => setConfirming(false)} />
          </View>
        </View>
      ) : null}
    </View>
  );
}

function LinkButton({ label, icon, url }: { label: string; icon: Parameters<typeof Icon>[0]['name']; url: string }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={label} onPress={() => Linking.openURL(url)} style={({ pressed }) => [s.link, pressed && { opacity: 0.7 }]}>
      <Icon name={icon} size={18} color={colors.primaryDark} />
      <Text style={s.linkText}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  group: { fontSize: 17, fontWeight: '800', color: colors.text, marginTop: 4 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, gap: 10, ...shadow },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  title: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  badge: { borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 13, fontWeight: '700' },
  when: { fontSize: 16, fontWeight: '600', color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
  score: { fontSize: 14, fontWeight: '700', color: colors.primaryDark },
  note: { fontSize: 14, color: colors.text },
  contact: { backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: 12, gap: 8 },
  address: { fontSize: 16, fontWeight: '700', color: colors.text },
  links: { flexDirection: 'row', gap: 8 },
  link: {
    flex: 1,
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: colors.card,
    borderRadius: radius.md,
  },
  linkText: { color: colors.primaryDark, fontWeight: '700', fontSize: 14 },
});
