// התור של עמדה (לבעלים, US-107, US-110): מי בטיפול עכשיו, ומי ממתין.
// ברירת המחדל: לפי הציון של הגדרות התור (זמן הגעה מול זמן טעינה). אפשר לסנן גם לפי מרחק הגעה או זמן טעינה (מהנמוך לגבוה).
// אישור = קביעת חלון הגעה להיום (למשל 13:45–13:50). אחר כך: הנהג בדרך -> הנהג לוחץ "הגעתי" (צ'אט נפתח) -> הסתיים.
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, StyleSheet, Text, TextInput, View } from 'react-native';

import { useBusy } from '@/components/BusyOverlay';
import { Dialog, dialogStyles } from '@/components/Dialog';
import { Chip, EmptyState, Message, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import {
  QueueEntry,
  STATUS_LABEL,
  approveRequest,
  finishCharging,
  markNoShow,
  rejectRequest,
  stationQueue,
  subscribeToRequests,
  timeText,
} from '@/lib/charging/requests';
import { formatDuration } from '@/lib/maps/route';
import { QueueWeights, getQueueWeights } from '@/lib/stations/hosting';

type Sort = 'score' | 'distance' | 'minutes';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const pad = (n: number) => String(n).padStart(2, '0');
const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

// "13:45" היום -> Date. שעה שכבר עברה היום = מחר (חלון שחוצה חצות).
function todayAt(text: string, after?: Date) {
  const [h, m] = text.split(':').map(Number);
  const d = new Date();
  d.setHours(h, m, 0, 0);
  if (after && d <= after) d.setDate(d.getDate() + 1);
  return d;
}

export default function QueueScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const busy = useBusy();
  const [entries, setEntries] = useState<QueueEntry[] | null>(null);
  const [weights, setWeights] = useState<QueueWeights | null>(null);
  const [sort, setSort] = useState<Sort>('score');
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [approving, setApproving] = useState<QueueEntry | null>(null);
  const [noShow, setNoShow] = useState<QueueEntry | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setEntries(await stationQueue(id));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    load();
    getQueueWeights().then(setWeights).catch(() => {});
    const stop = subscribeToRequests(load);
    return stop;
  }, [load]);

  const inProgress = useMemo(() => (entries ?? []).filter((e) => e.status !== 'waiting'), [entries]);
  // נהג מאושר אחד בכל פעם: אפשר לאשר את הבא רק כשאין מישהו שאושר, שאישר או שבדרך.
  const hasApproved = inProgress.some((e) => e.status === 'approved' || e.status === 'confirmed' || e.status === 'on_the_way');
  const waiting = useMemo(() => {
    const list = (entries ?? []).filter((e) => e.status === 'waiting');
    if (sort === 'distance') return [...list].sort((a, b) => a.distance_km - b.distance_km || a.eta_minutes - b.eta_minutes);
    if (sort === 'minutes') return [...list].sort((a, b) => a.minutes_requested - b.minutes_requested);
    return [...list].sort((a, b) => (a.queue_position ?? 0) - (b.queue_position ?? 0));
  }, [entries, sort]);

  async function act(entry: QueueEntry, fn: () => Promise<void>) {
    setError(null);
    setBusyId(entry.id);
    try {
      await busy.run(fn);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  if (!entries) {
    return <View style={[s.screen, { justifyContent: 'center', padding: 20 }]}>{error ? <Message text={error} /> : <ActivityIndicator color={colors.primary} />}</View>;
  }

  const header = (
    <View style={{ gap: 12 }}>
      {inProgress.length ? (
        <View style={{ gap: 10 }}>
          <Text style={s.section}>בטיפול עכשיו</Text>
          {inProgress.map((e) => (
            <EntryCard key={e.id} entry={e}>
              <PrimaryButton
                title="צ׳אט עם הנהג/ת"
                variant="outline"
                icon={{ ios: 'bubble.left.and.bubble.right.fill', android: 'forum', web: 'forum' }}
                onPress={() => router.push({ pathname: '/chat', params: { id: e.id } })}
              />
              {e.status === 'charging' ? (
                <PrimaryButton title="הטעינה הסתיימה" loading={busyId === e.id} onPress={() => act(e, () => finishCharging(e.id))} />
              ) : null}
              {e.status === 'approved' ? (
                <PrimaryButton title="ביטול האישור" variant="outline" loading={busyId === e.id} onPress={() => act(e, () => rejectRequest(e.id))} />
              ) : null}
              {e.status === 'confirmed' || e.status === 'on_the_way' ? (
                <PrimaryButton title="לא הגיע/ה" variant="outline" loading={busyId === e.id} onPress={() => setNoShow(e)} />
              ) : null}
            </EntryCard>
          ))}
        </View>
      ) : null}

      <Text style={s.section}>ממתינים בתור ({waiting.length})</Text>
      {weights ? (
        <Text style={s.muted}>
          הסדר לפי ההגדרות שלך: {weights.arrival_weight}% זמן הגעה, {weights.charge_weight}% זמן טעינה מבוקש.
        </Text>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <Chip label="לפי הגדרות התור" active={sort === 'score'} onPress={() => setSort('score')} />
        <Chip label="מרחק הגעה ↑" active={sort === 'distance'} onPress={() => setSort('distance')} />
        <Chip label="זמן טעינה מבוקש ↑" active={sort === 'minutes'} onPress={() => setSort('minutes')} />
      </View>
      {hasApproved && waiting.length ? (
        <Text style={s.muted}>יש נהג מאושר לעמדה. את הבא בתור אפשר לאשר כשהוא יגיע, יבטל או לא יגיע.</Text>
      ) : null}
      <Message text={error} />
    </View>
  );

  return (
    <>
      <FlatList
        style={s.screen}
        contentContainerStyle={s.content}
        data={waiting}
        keyExtractor={(e) => e.id}
        ListHeaderComponent={header}
        ListEmptyComponent={
          <EmptyState icon={{ ios: 'person.3', android: 'groups', web: 'groups' }} title="אין ממתינים" text="כשנהג יבקש לטעון בעמדה, הוא יופיע כאן." />
        }
        renderItem={({ item: e }) => (
          <EntryCard entry={e}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 2 }}>
                {hasApproved ? (
                  <Text style={[s.muted, { paddingVertical: 12 }]}>אפשר לאשר כשהנהג המאושר יגיע או יצא מהתור</Text>
                ) : (
                  <PrimaryButton title="אישור וקביעת חלון הגעה" onPress={() => setApproving(e)} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton title="דחייה" variant="outline" loading={busyId === e.id} onPress={() => act(e, () => rejectRequest(e.id))} />
              </View>
            </View>
          </EntryCard>
        )}
      />
      <Dialog
        visible={!!noShow}
        title={`${noShow?.driver_name ?? 'הנהג/ת'} לא הגיע/ה?`}
        onClose={() => setNoShow(null)}>
        <Text style={s.muted}>הבקשה תיסגר, הנהג/ת יקבל/תקבל עדכון, והבא בתור יקבל הודעה שהעמדה התפנתה.</Text>
        <PrimaryButton
          title="כן, לא הגיע/ה"
          onPress={async () => {
            const e = noShow!;
            setNoShow(null);
            await act(e, () => markNoShow(e.id));
          }}
        />
        <PrimaryButton title="ביטול" variant="ghost" onPress={() => setNoShow(null)} />
      </Dialog>
      <ApproveDialog
        entry={approving}
        onClose={() => setApproving(null)}
        onApprove={async (start, end) => {
          const e = approving!;
          setApproving(null);
          await act(e, () => approveRequest(e.id, start, end));
        }}
      />
    </>
  );
}

function EntryCard({ entry: e, children }: { entry: QueueEntry; children?: React.ReactNode }) {
  return (
    <View style={s.card}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {e.queue_position ? (
          <View style={s.position}>
            <Text style={s.positionText}>{e.queue_position}</Text>
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={s.name}>{e.driver_name}</Text>
          <Text style={s.muted}>{STATUS_LABEL[e.status]}{e.window_start && e.window_end ? ` · חלון ${timeText(e.window_start)}–${timeText(e.window_end)}` : ''}</Text>
        </View>
        {e.score !== null ? <Text style={s.score}>ציון {e.score}</Text> : null}
      </View>
      <View style={s.stats}>
        <Stat label="הגעה" value={formatDuration(e.status === 'on_the_way' && e.trip_eta_minutes !== null ? e.trip_eta_minutes : e.eta_minutes)} />
        <Stat label="מרחק" value={`${e.distance_km.toFixed(1)} ק״מ`} />
        <Stat label="טעינה" value={formatDuration(e.minutes_requested)} />
      </View>
      {e.status === 'on_the_way' && e.trip_started_at ? (
        <Text style={[s.muted, { color: colors.primaryDark, fontWeight: '700' }]}>
          יצא/ה ב-{timeText(e.trip_started_at)}, צפי הגעה {timeText(new Date(new Date(e.trip_started_at).getTime() + (e.trip_eta_minutes ?? 0) * 60000).toISOString())}
        </Text>
      ) : null}
      {children}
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

// חלון הגעה: מ-עד, היום. ברירת המחדל: מתי שהנהג יכול להגיע (מעוגל ל-5 דק׳), וחלון של 10 דק׳.
function ApproveDialog({
  entry,
  onClose,
  onApprove,
}: {
  entry: QueueEntry | null;
  onClose: () => void;
  onApprove: (start: Date, end: Date) => void;
}) {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!entry) return;
    const start = new Date(Date.now() + entry.eta_minutes * 60000);
    start.setMinutes(Math.ceil(start.getMinutes() / 5) * 5, 0, 0);
    setFrom(hhmm(start));
    setTo(hhmm(new Date(start.getTime() + 10 * 60000)));
    setError(null);
  }, [entry]);

  function submit() {
    if (!TIME.test(from) || !TIME.test(to)) return setError('כתבו שעות כמו 13:45.');
    const start = todayAt(from, new Date(Date.now() - 60 * 60000));
    const end = todayAt(to, start);
    if (end.getTime() - start.getTime() > 3 * 60 * 60000) return setError('חלון ההגעה יכול להיות עד 3 שעות.');
    if (end <= new Date()) return setError('חלון ההגעה כבר עבר.');
    onApprove(start, end);
  }

  return (
    <Dialog visible={entry !== null} title={entry ? `אישור ל${entry.driver_name}` : ''} onClose={onClose}>
      <Text style={dialogStyles.text}>
        קבעו חלון זמן להיום שבו הנהג/ת צריך/ה להגיע, ושבו תהיו זמינים לפתוח את העמדה. הנהג/ת יקבל/תקבל אותו יחד עם הטופס.
      </Text>
      {entry ? <Text style={dialogStyles.muted}>זמן ההגעה של הנהג/ת: כ-{formatDuration(entry.eta_minutes)}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center' }}>
        <Text style={dialogStyles.text}>מ-</Text>
        <TextInput accessibilityLabel="תחילת חלון ההגעה" value={from} onChangeText={setFrom} maxLength={5} inputMode="numeric" style={s.time} />
        <Text style={dialogStyles.text}>עד</Text>
        <TextInput accessibilityLabel="סוף חלון ההגעה" value={to} onChangeText={setTo} maxLength={5} inputMode="numeric" style={s.time} />
      </View>
      <Message text={error} />
      <PrimaryButton title="אישור ושליחה לנהג/ת" onPress={submit} />
      <PrimaryButton title="ביטול" variant="outline" onPress={onClose} />
    </Dialog>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center', flexGrow: 1 },
  section: { fontSize: 17, fontWeight: '800', color: colors.text },
  muted: { fontSize: 13, color: colors.muted },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, gap: 10, ...shadow },
  position: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'center' },
  positionText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  name: { fontSize: 17, fontWeight: '800', color: colors.text },
  score: { fontSize: 13, fontWeight: '700', color: colors.muted },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: colors.field, borderRadius: radius.md, paddingVertical: 8, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 15, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 12, color: colors.muted },
  time: {
    width: 84,
    height: 48,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.field,
    textAlign: 'center',
    fontSize: 20,
    fontWeight: '700',
    color: colors.text,
  },
});
