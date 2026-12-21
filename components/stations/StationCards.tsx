// כרטיסי העמדות של מסך החיפוש ומסך המפה: עמדה, מסלול, Waze וכותרת טווח מרחק.
import { router } from 'expo-router';
import { ActivityIndicator, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, colors, radius, shadow } from '@/components/ui';
import { Band, distanceBand } from '@/lib/distance';
import { Route, formatDuration } from '@/lib/maps/route';
import { dayText, timeText } from '@/lib/bookings/bookings';
import { HostItem, PublicItem, Station } from '@/lib/stations/nearby';
import { CONNECTORS } from '@/lib/stations/stations';

// US-115: ניווט ב-Waze.
const wazeUrl = (s: PublicItem) => `https://waze.com/ul?ll=${s.lat},${s.lng}&navigate=yes`;

// עמדה סגורה או תפוסה: אפורה, עם מנעול וטקסט (US-117).
export const LOCKED = '#667085';

// onRoute: במפה, הכפתור הראשי מציג את המסלול עם הזרם. ברשימה אין מפה, ולכן ישר Waze.
export function StationCard({ station: s, onRoute }: { station: Station; onRoute?: () => void }) {
  const band = distanceBand(s.distance_km);
  const locked = s.kind === 'private' && s.state !== 'free';
  return (
    <View style={[findStyles.card, { borderStartWidth: 4, borderStartColor: locked ? LOCKED : band.color }]}>
      <View style={findStyles.cardTop}>
        <View style={[findStyles.bolt, locked && { backgroundColor: LOCKED }]}>
          <Icon
            name={
              locked
                ? { ios: 'lock.fill', android: 'lock', web: 'lock' }
                : s.kind === 'private'
                  ? { ios: 'house.fill', android: 'home', web: 'home' }
                  : { ios: 'bolt.fill', android: 'bolt', web: 'bolt' }
            }
            size={20}
            color="#fff"
          />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={findStyles.cardTitle} numberOfLines={2}>
            {s.name}
          </Text>
          <Text style={findStyles.muted}>{s.kind === 'private' ? `ביתית · ${s.area}` : 'ציבורית · אין מידע על זמינות'}</Text>
        </View>
        <View style={[findStyles.distance, { backgroundColor: band.soft }]}>
          <Text style={[findStyles.distanceText, { color: band.color }]}>{s.distance_km.toFixed(1)} ק״מ</Text>
        </View>
      </View>
      {s.kind === 'private' ? <PrivateBody station={s} /> : <PublicBody station={s} onRoute={onRoute} />}
    </View>
  );
}

// עמדה של מארח: מצב, מחיר וכניסה להזמנה. בלי ניווט, כי הכתובת נחשפת רק אחרי הזמנה מאושרת.
function PrivateBody({ station: s }: { station: HostItem }) {
  const next = s.next_free_at ? ` ${dayText(s.next_free_at)}, ${timeText(s.next_free_at)}` : null;
  const state =
    s.state === 'free' ? 'פנויה עכשיו' : s.state === 'busy' ? `תפוסה${next ? `, מתפנה${next}` : ''}` : next ? `סגורה, נפתחת${next}` : 'סגורה, עוד אין שעות';
  return (
    <>
      <View style={findStyles.badges}>
        <Badge label={state} fast={s.state !== 'free'} />
        <Text style={[findStyles.muted, { marginStart: 'auto' }]}>
          {s.price_per_hour} ₪ לשעה · {s.power_kw} קילוואט · {CONNECTORS[s.connector_type]}
        </Text>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`הזמנת טעינה ב${s.name}`}
        onPress={() => router.push({ pathname: '/station/[id]', params: { id: s.id } })}
        style={({ pressed }) => [findStyles.routeBtn, pressed && { opacity: 0.8 }]}>
        <Text style={findStyles.routeBtnText}>{s.state === 'free' ? 'הזמנת טעינה' : s.state === 'busy' ? 'כניסה לתור או זמן אחר' : 'בחירת זמן אחר'}</Text>
      </Pressable>
    </>
  );
}

function PublicBody({ station: s, onRoute }: { station: PublicItem; onRoute?: () => void }) {
  return (
    <>
      <View style={findStyles.badges}>
        {s.fast_points > 0 ? <Badge label={`${s.fast_points} מהירות`} fast /> : null}
        {s.slow_points > 0 ? <Badge label={`${s.slow_points} רגילות`} /> : null}
        <Text style={[findStyles.muted, { marginStart: 'auto' }]}>{s.operator}</Text>
      </View>
      {onRoute ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`הצגת מסלול אל ${s.name}`}
          onPress={onRoute}
          style={({ pressed }) => [findStyles.routeBtn, pressed && { opacity: 0.8 }]}>
          <Icon name={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }} size={18} color="#fff" />
          <Text style={findStyles.routeBtnText}>ניווט לעמדה</Text>
        </Pressable>
      ) : (
        <WazeButton station={s} />
      )}
    </>
  );
}

function WazeButton({ station: s, primary }: { station: PublicItem; primary?: boolean }) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`נסיעה ב-Waze אל ${s.name}`}
      onPress={() => Linking.openURL(wazeUrl(s))}
      style={({ pressed }) => [primary ? findStyles.routeBtn : findStyles.directions, { flex: 1 }, pressed && { opacity: 0.8 }]}>
      <Icon
        name={{ ios: 'arrow.triangle.turn.up.right.diamond.fill', android: 'directions', web: 'directions' }}
        size={18}
        color={primary ? '#fff' : colors.primaryDark}
      />
      <Text style={primary ? findStyles.routeBtnText : findStyles.directionsText}>{primary ? 'נסיעה ב-Waze' : 'ניווט ב-Waze'}</Text>
    </Pressable>
  );
}

// הכרטיס בזמן ניווט: מרחק וזמן בכביש, Waze, וביטול.
export function RouteCard({
  station: s,
  route,
  error,
  onCancel,
}: {
  station: PublicItem;
  route: Route | null;
  error: string | null;
  onCancel: () => void;
}) {
  return (
    <View style={[findStyles.card, { borderStartWidth: 4, borderStartColor: colors.primaryDark }]}>
      <Text style={findStyles.cardTitle} numberOfLines={1}>
        {s.name}
      </Text>
      {route ? (
        <View style={findStyles.routeStats}>
          <View style={findStyles.stat}>
            <Text style={findStyles.statValue}>{formatDuration(route.minutes)}</Text>
            <Text style={findStyles.muted}>זמן נסיעה</Text>
          </View>
          <View style={findStyles.stat}>
            <Text style={findStyles.statValue}>{route.distanceKm.toFixed(1)} ק״מ</Text>
            <Text style={findStyles.muted}>בכביש</Text>
          </View>
        </View>
      ) : error ? (
        <Text style={findStyles.routeError} accessibilityRole="alert">
          {error}
        </Text>
      ) : (
        <View style={findStyles.routeLoading}>
          <ActivityIndicator color={colors.primary} />
          <Text style={findStyles.muted}>מחשבים מסלול…</Text>
        </View>
      )}
      <View style={findStyles.routeActions}>
        <WazeButton station={s} primary />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="ביטול הניווט"
          onPress={onCancel}
          style={({ pressed }) => [findStyles.cancelBtn, pressed && { opacity: 0.7 }]}>
          <Text style={findStyles.cancelText}>ביטול</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function BandHeader({ band, shown, total }: { band: Band; shown: number; total: number }) {
  return (
    <View style={findStyles.bandHeader} accessibilityRole="header">
      <View style={[findStyles.bandDot, { backgroundColor: band.color }]} />
      <Text style={findStyles.bandTitle}>
        <Text style={{ color: band.color }}>{band.label}</Text> - {band.note}
      </Text>
      <Text style={findStyles.bandCount}>{shown < total ? `${shown} הקרובות מתוך ${total}` : total === 1 ? 'עמדה אחת' : `${total} עמדות`}</Text>
    </View>
  );
}

function Badge({ label, fast }: { label: string; fast?: boolean }) {
  return (
    <View style={[findStyles.badge, fast && { backgroundColor: '#FEF3C7' }]}>
      <Text style={[findStyles.badgeText, fast && { color: '#92400E' }]}>{label}</Text>
    </View>
  );
}

export const findStyles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 14, gap: 6 },
  eyebrow: { fontSize: 12, fontWeight: '700', color: colors.primaryDark, letterSpacing: 1 },
  title: { fontSize: 32, fontWeight: '800', color: colors.text, letterSpacing: -0.8 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  viewBtn: {
    marginStart: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 44,
    paddingHorizontal: 14,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
  },
  viewBtnText: { color: colors.primaryDark, fontWeight: '700', fontSize: 15 },
  sheet: { position: 'absolute', start: 0, end: 0, bottom: 12, paddingHorizontal: 12, alignItems: 'center' },
  sheetInner: { width: '100%', maxWidth: 520 },
  locateBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  muted: { color: colors.muted, fontSize: 14 },
  count: { color: colors.muted, fontSize: 14, fontWeight: '500', marginBottom: 2 },
  list: { paddingHorizontal: 20, paddingBottom: 24, gap: 12, maxWidth: 640, width: '100%', alignSelf: 'center', flexGrow: 1 },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, gap: 12, ...shadow },
  cardTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  bolt: { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  distance: { backgroundColor: colors.field, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 5 },
  distanceText: { fontSize: 13, fontWeight: '700', color: colors.text },
  bandHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  bandDot: { width: 10, height: 10, borderRadius: radius.pill },
  bandTitle: { flexShrink: 1, fontSize: 15, fontWeight: '800', color: colors.text },
  bandCount: { marginStart: 'auto', fontSize: 13, fontWeight: '500', color: colors.muted },
  badges: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  badge: { backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 13, fontWeight: '700', color: colors.primaryDark },
  directions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primarySoft,
    borderRadius: radius.md,
    paddingVertical: 11,
  },
  directionsText: { color: colors.primaryDark, fontWeight: '700', fontSize: 15 },
  routeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primaryDark,
    borderRadius: radius.md,
    minHeight: 44,
    paddingVertical: 11,
  },
  routeBtnText: { color: '#fff', fontWeight: '700', fontSize: 15 },
  routeStats: { flexDirection: 'row', gap: 12 },
  stat: { flex: 1, backgroundColor: colors.primarySoft, borderRadius: radius.md, paddingVertical: 10, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 20, fontWeight: '800', color: colors.primaryDark },
  routeLoading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 12 },
  routeError: { color: '#BE123C', fontSize: 14, fontWeight: '600' },
  routeActions: { flexDirection: 'row', gap: 8 },
  cancelBtn: {
    minHeight: 44,
    paddingHorizontal: 18,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: { color: colors.text, fontWeight: '700', fontSize: 15 },
});
