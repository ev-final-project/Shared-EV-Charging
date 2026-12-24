// הבקשה שלי לעמדה פרטית, צעד אחר צעד:
// בתור (מקום בתור, US-104) -> אושרה: הטופס של הבעלים וחלון ההגעה, ואני מאשר -> "הכי מהיר עם Waze":
// שאלה "יוצאים עכשיו?", ואם כן הבעלים מקבל עדכון עם זמן ההגעה ו-Waze נפתח -> "הגעתי": הבעלים מקבל הודעה
// והצ'אט נפתח -> טעינה -> סיום. הצ'אט פתוח מאישור הבעלים.
import * as Location from 'expo-location';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useBusy } from '@/components/BusyOverlay';
import { Dialog, dialogStyles } from '@/components/Dialog';
import { FormAnswersView } from '@/components/charging/FormAnswersView';
import { driverArrived } from '@/lib/charging/chat';
import { WazeButton } from '@/components/stations/StationCards';
import { EmptyState, Icon, IconName, Message, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import {
  ACTIVE_STATUSES,
  ChargeRequest,
  STATUS_LABEL,
  cancelRequest,
  confirmRequest,
  exactLocation,
  finishCharging,
  getRequest,
  myQueuePosition,
  startTrip,
  subscribeToRequests,
  timeText,
} from '@/lib/charging/requests';
import { refreshEta } from '@/lib/charging/etaRefresh';
import { openNavigation } from '@/lib/maps/navigate';
import { computeRoute, formatDuration } from '@/lib/maps/route';

type Place = { address: string; lat: number; lng: number };

export default function RequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const overlay = useBusy();
  const [request, setRequest] = useState<ChargeRequest | null>(null);
  const [position, setPosition] = useState<number | null>(null);
  const [place, setPlace] = useState<Place | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [askLeave, setAskLeave] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const r = await getRequest(id);
      setRequest(r);
      setPosition(r.status === 'waiting' ? await myQueuePosition(r.id) : null);
      // הכתובת המדויקת נפתחת רק אחרי אישור הבעלים.
      let exact: Place | null = null;
      if (['approved', 'confirmed', 'on_the_way', 'charging'].includes(r.status)) {
        exact = await exactLocation(r.station_id);
        setPlace(exact);
      }
      refreshEta(r, exact);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    load();
    const stop = subscribeToRequests(load);
    const timer = setInterval(load, 20000);
    return () => {
      stop();
      clearInterval(timer);
    };
  }, [load]);

  async function act(fn: () => Promise<void>) {
    setError(null);
    setBusy(true);
    try {
      await overlay.run(fn);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  // "יוצאים עכשיו": זמן הגעה עדכני מהמיקום שלי, עדכון לבעלים, ואז Waze.
  async function leaveNow() {
    if (!request || !place) return;
    setAskLeave(false);
    await act(async () => {
      // לכל היותר 3 שניות לזמן הגעה עדכני, כדי ש-Waze ייפתח מיד אחרי הלחיצה.
      const fresh = (async () => {
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        return (await computeRoute({ lat: pos.coords.latitude, lng: pos.coords.longitude }, place)).minutes;
      })().catch(() => null);
      const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000));
      const eta = (await Promise.race([fresh, timeout])) ?? request.eta_minutes;
      await startTrip(request.id, eta);
      openNavigation('waze', place.lat, place.lng);
    });
  }

  if (!request) {
    return (
      <View style={[s.screen, { justifyContent: 'center', padding: 20 }]}>
        {error ? <Message text={error} /> : <ActivityIndicator color={colors.primary} />}
      </View>
    );
  }

  const active = ACTIVE_STATUSES.includes(request.status);
  const window = request.window_start && request.window_end ? `${timeText(request.window_start)}–${timeText(request.window_end)}` : null;

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <View style={s.card}>
        <Text style={s.eyebrow}>עמדה פרטית · {request.station?.area}</Text>
        <Text style={s.title} accessibilityRole="header">
          {request.station?.name ?? 'הבקשה שלך'}
        </Text>
        <StatusSteps status={request.status} />
        <View style={s.stats}>
          <Stat label="טעינה מבוקשת" value={formatDuration(request.minutes_requested)} />
          <Stat label="זמן הגעה" value={formatDuration(request.trip_eta_minutes ?? request.eta_minutes)} />
          {request.station ? <Stat label="מחיר לשעה" value={`${request.station.price_per_hour} ש״ח`} /> : null}
        </View>
      </View>

      {request.status === 'waiting' ? (
        <Box icon={{ ios: 'person.3.fill', android: 'groups', web: 'groups' }} title={position ? `מקום ${position} בתור` : 'בתור'}>
          <Text style={dialogStyles.text}>הבעלים יאשר ויקבע חלון הגעה. נעדכן אותך כאן ובהודעה. בקשה שלא אושרה תוך שעתיים פגה.</Text>
        </Box>
      ) : null}

      {window && active ? (
        <Box icon={{ ios: 'clock.fill', android: 'schedule', web: 'schedule' }} title={`חלון ההגעה: היום ${window}`}>
          <Text style={dialogStyles.text}>צריך להגיע בתוך החלון הזה. גם הבעלים יהיה זמין לפתוח את העמדה.</Text>
        </Box>
      ) : null}

      {place && active ? (
        <Box icon={{ ios: 'mappin.circle.fill', android: 'location_on', web: 'location_on' }} title="הכתובת">
          <Text style={dialogStyles.text}>{place.address}</Text>
        </Box>
      ) : null}

      {['approved', 'confirmed', 'on_the_way', 'charging'].includes(request.status) ? (
        <Box icon={{ ios: 'doc.text.fill', android: 'description', web: 'description' }} title="פרטים מהבעלים">
          <FormAnswersView stationId={request.station_id} />
        </Box>
      ) : null}

      <Message text={error} />

      {request.status === 'approved' ? (
        <PrimaryButton title="קראתי, מאשר את הפרטים ואת חלון ההגעה" onPress={() => act(() => confirmRequest(request.id))} loading={busy} />
      ) : null}

      {request.status === 'confirmed' && place ? (
        <WazeButton lat={place.lat} lng={place.lng} name={request.station?.name ?? ''} onPress={() => setAskLeave(true)} />
      ) : null}

      {request.status === 'on_the_way' && place ? (
        <>
          <Message text="הבעלים קיבל עדכון שאת/ה בדרך." kind="success" />
          <WazeButton lat={place.lat} lng={place.lng} name={request.station?.name ?? ''} />
        </>
      ) : null}

      {['confirmed', 'on_the_way'].includes(request.status) ? (
        <PrimaryButton
          title="הגעתי"
          icon={{ ios: 'mappin.and.ellipse', android: 'where_to_vote', web: 'where_to_vote' }}
          loading={busy}
          onPress={() =>
            act(async () => {
              await driverArrived(request.id);
              router.push({ pathname: '/chat', params: { id: request.id } });
            })
          }
        />
      ) : null}

      {['approved', 'confirmed', 'on_the_way', 'charging'].includes(request.status) ? (
        <PrimaryButton
          title="צ׳אט עם הבעלים"
          variant="outline"
          icon={{ ios: 'bubble.left.and.bubble.right.fill', android: 'forum', web: 'forum' }}
          onPress={() => router.push({ pathname: '/chat', params: { id: request.id } })}
        />
      ) : null}

      {request.status === 'charging' ? (
        <PrimaryButton title="סיימתי לטעון" onPress={() => act(() => finishCharging(request.id))} loading={busy} />
      ) : null}

      {['waiting', 'approved', 'confirmed', 'on_the_way'].includes(request.status) && !busy ? (
        <PrimaryButton title="ביטול הבקשה" variant="outline" onPress={() => act(() => cancelRequest(request.id))} />
      ) : null}

      {!active ? (
        <EmptyState
          icon={{ ios: 'checkmark.circle', android: 'task_alt', web: 'task_alt' }}
          title={STATUS_LABEL[request.status]}
          text="אפשר לבקש עמדה מהמסך הראשי."
        />
      ) : null}

      <Dialog visible={askLeave} title="יוצאים עכשיו לכיוון העמדה?" onClose={() => setAskLeave(false)}>
        <Text style={dialogStyles.text}>
          הבעלים יקבל עדכון שאת/ה בדרך, עם זמן ההגעה. אחר כך ייפתח Waze עם הניווט.
        </Text>
        {window ? <Text style={dialogStyles.muted}>חלון ההגעה: היום {window}</Text> : null}
        <PrimaryButton title="כן, יוצא/ת עכשיו" onPress={leaveNow} loading={busy} />
        <PrimaryButton title="עוד לא" variant="outline" onPress={() => setAskLeave(false)} />
      </Dialog>
    </ScrollView>
  );
}

// הצעדים: בקשה -> אישור -> בדרך -> טעינה.
const STEPS: { label: string; done: (s: ChargeRequest['status']) => boolean }[] = [
  { label: 'בתור', done: () => true },
  { label: 'אושרה', done: (s) => ['approved', 'confirmed', 'on_the_way', 'charging', 'done'].includes(s) },
  { label: 'בדרך', done: (s) => ['on_the_way', 'charging', 'done'].includes(s) },
  { label: 'טעינה', done: (s) => ['charging', 'done'].includes(s) },
];

function StatusSteps({ status }: { status: ChargeRequest['status'] }) {
  const ended = ['rejected', 'cancelled', 'expired', 'no_show'].includes(status);
  return (
    <View style={{ gap: 6 }} accessibilityLabel={`מצב הבקשה: ${STATUS_LABEL[status]}`}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {STEPS.map((step) => (
          <View
            key={step.label}
            style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: ended ? colors.border : step.done(status) ? colors.primary : colors.border }}
          />
        ))}
      </View>
      <Text style={{ fontSize: 15, fontWeight: '800', color: ended ? colors.error : colors.primaryDark }}>{STATUS_LABEL[status]}</Text>
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={s.stat}>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

function Box({ icon, title, children }: { icon: IconName; title: string; children: React.ReactNode }) {
  return (
    <View style={s.card}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name={icon} size={20} color={colors.primaryDark} />
        <Text style={s.boxTitle}>{title}</Text>
      </View>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, maxWidth: 520, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, gap: 10, ...shadow },
  eyebrow: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: colors.primarySoft, borderRadius: radius.md, paddingVertical: 10, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 17, fontWeight: '800', color: colors.primaryDark },
  statLabel: { fontSize: 12, color: colors.muted },
  boxTitle: { fontSize: 16, fontWeight: '800', color: colors.text, flex: 1 },
});
