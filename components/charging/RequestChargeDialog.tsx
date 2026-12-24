// בקשה לטעון בעמדה פרטית (US-108, US-109): כמה זמן רוצים לטעון, וזמן ההגעה לפי Google.
// "כמה מתח צריך" נעול: ממשק AI שעוד בעבודה (US-112).
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';

import { useBusy } from '@/components/BusyOverlay';
import { Dialog, dialogStyles } from '@/components/Dialog';
import { Chip, Icon, Message, PrimaryButton, colors, radius } from '@/components/ui';
import { PrivateStation, requestCharge } from '@/lib/charging/requests';
import { Route, computeRoute, formatDuration } from '@/lib/maps/route';
import { Coords } from '@/lib/useNearbyStations';

const MINUTE_OPTIONS = [15, 30, 45, 60, 90, 120, 180];

export function RequestChargeDialog({
  station,
  me,
  onClose,
  onSent,
}: {
  station: PrivateStation | null;
  me: Coords | null;
  onClose: () => void;
  onSent: () => void;
}) {
  const busy = useBusy();
  const [minutes, setMinutes] = useState(60);
  const [route, setRoute] = useState<Route | null>(null);
  const [routeFailed, setRouteFailed] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // זמן ההגעה: מסלול נסיעה אל האזור של העמדה (הכתובת המדויקת עוד לא גלויה).
  useEffect(() => {
    setRoute(null);
    setRouteFailed(false);
    setError(null);
    if (!station || !me) return;
    const ctrl = new AbortController();
    computeRoute(me, { lat: station.lat, lng: station.lng }, ctrl.signal)
      .then(setRoute)
      .catch(() => !ctrl.signal.aborted && setRouteFailed(true));
    return () => ctrl.abort();
  }, [station, me]);

  // בלי מסלול: הערכה לפי מרחק בקו אווירי (כ-40 קמ״ש בעיר).
  const etaMinutes = route?.minutes ?? (station ? Math.max(1, Math.round((station.distance_km / 40) * 60)) : 0);
  const distanceKm = route?.distanceKm ?? station?.distance_km ?? 0;

  async function send() {
    if (!station) return;
    setError(null);
    setSending(true);
    try {
      const id = await busy.run(() => requestCharge(station.id, minutes, etaMinutes, distanceKm), 'שולחים את הבקשה…');
      onSent();
      onClose();
      router.push({ pathname: '/profile/request', params: { id } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <Dialog visible={station !== null} title={station ? `בקשה לטעון ב${station.name}` : ''} onClose={onClose}>
      <Text style={dialogStyles.muted}>
        הבקשה נכנסת לתור של העמדה. הבעלים מאשר וקובע חלון הגעה, ואז תקבלו את פרטי ההגעה.
      </Text>

      <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>כמה זמן תרצו לטעון?</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {MINUTE_OPTIONS.map((m) => (
          <Chip key={m} label={formatDuration(m)} active={minutes === m} onPress={() => setMinutes(m)} />
        ))}
      </View>

      {/* US-112: נעול עד שממשק ה-AI יהיה מוכן */}
      <View
        accessibilityRole="button"
        accessibilityState={{ disabled: true }}
        accessibilityLabel="כמה מתח צריך לטעון. נעול: ממשק AI, בעבודה"
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
          padding: 12,
          borderRadius: radius.md,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: colors.border,
          backgroundColor: '#F9FAFB',
        }}>
        <Icon name={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} size={18} color={colors.muted} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.muted }}>כמה מתח צריך לטעון?</Text>
          <Text style={{ fontSize: 13, color: colors.muted }}>ממשק AI · בעבודה, יהיה זמין בהמשך</Text>
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: 12 }}>
        <Icon name={{ ios: 'car.fill', android: 'directions_car', web: 'directions_car' }} size={18} color={colors.primaryDark} />
        {route || routeFailed ? (
          <Text style={{ flex: 1, fontSize: 15, color: colors.primaryDark, fontWeight: '600' }}>
            הגעה בעוד כ-{formatDuration(etaMinutes)} ({distanceKm.toFixed(1)} ק״מ)
          </Text>
        ) : (
          <>
            <ActivityIndicator color={colors.primary} />
            <Text style={{ fontSize: 15, color: colors.primaryDark }}>מחשבים זמן הגעה…</Text>
          </>
        )}
      </View>

      <Message text={error} />
      <PrimaryButton title="שליחת בקשה" onPress={send} loading={sending} />
      {sending ? null : <PrimaryButton title="ביטול" variant="outline" onPress={onClose} />}
    </Dialog>
  );
}
