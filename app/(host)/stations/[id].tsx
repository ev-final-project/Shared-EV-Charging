// ניהול עמדה (לבעלים): פתיחה וסגירה ידנית, שעות פתיחה קבועות, הטופס לנהגים, וכניסה לתור.
// סגירה ידנית נחסמת כשנהג בדרך לעמדה או מטעין בה (נאכף במסד הנתונים).
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';

import { useBusy } from '@/components/BusyOverlay';
import { Dialog, dialogStyles } from '@/components/Dialog';
import { stationState } from '@/components/hosting/HostStations';
import { Chip, Field, Icon, Message, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import { peek, put } from '@/lib/cache';
import {
  DayHours,
  FormAnswer,
  FormQuestion,
  ManualState,
  MyStation,
  WEEKDAYS,
  deleteAnswer,
  deleteStation,
  formPhotoUrl,
  getAnswers,
  getHours,
  listQuestions,
  myStations,
  saveAnswer,
  saveHours,
  setManualState,
  uploadFormPhoto,
} from '@/lib/stations/hosting';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

type Feedback = { text: string; kind: 'error' | 'success' } | null;

export default function ManageStationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [station, setStation] = useState<MyStation | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const list = await myStations();
      put('my-stations', list);
      setStation(list.find((st) => st.id === id) ?? null);
      if (!list.some((st) => st.id === id)) setError('העמדה לא נמצאה.');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    reload();
  }, [reload]);

  if (!station) {
    return <View style={[s.screen, { justifyContent: 'center', padding: 20 }]}>{error ? <Message text={error} /> : <ActivityIndicator color={colors.primary} />}</View>;
  }

  const state = stationState(station);
  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <View style={s.card}>
        <Text style={s.title} accessibilityRole="header">
          {station.name}
        </Text>
        <Text style={s.muted}>{station.address ?? station.area}</Text>
        <View style={[s.state, { backgroundColor: state.soft }]}>
          <Text style={[s.stateText, { color: state.color }]}>{state.text}</Text>
        </View>
        {station.status === 'active' && !station.form_complete ? (
          <Message text="נהגים לא יכולים לבקש לטעון כאן עד שתענו על כל שאלות החובה (*) ב״הטופס לנהגים״ למטה, ותשמרו." />
        ) : null}
        <PrimaryButton
          title={station.waiting ? `לתור של העמדה (${station.waiting} ממתינים)` : 'לתור של העמדה'}
          icon={{ ios: 'person.3.fill', android: 'groups', web: 'groups' }}
          onPress={() => router.push({ pathname: '/stations/queue', params: { id: station.id } })}
        />
      </View>

      <OpenClose station={station} onChanged={reload} />
      <HoursEditor stationId={station.id} onSaved={reload} />
      <FormEditor stationId={station.id} onSaved={reload} />
      <DeleteStation station={station} />
    </ScrollView>
  );
}

// ---------- מחיקת העמדה ----------
// מחיקה מלאה: העמדה נעלמת מהמפה ומהרשימות לכל המשתמשים, יחד עם הבקשות, הצ'אטים וההיסטוריה שלה.
function DeleteStation({ station }: { station: MyStation }) {
  const [open, setOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { run } = useBusy();

  async function confirm() {
    setError(null);
    setDeleting(true);
    try {
      await run(() => deleteStation(station.id), 'מוחקים את העמדה…');
      put('my-stations', (peek<MyStation[]>('my-stations') ?? []).filter((st) => st.id !== station.id));
      setOpen(false);
      router.replace('/stations');
    } catch (e) {
      setError((e as Error).message);
      setDeleting(false);
    }
  }

  const close = () => {
    if (deleting) return;
    setError(null);
    setOpen(false);
  };

  return (
    <View style={[s.card, s.dangerCard]}>
      <Text style={s.muted}>מחיקת העמדה היא סופית. היא תוסר מהאפליקציה לכל המשתמשים.</Text>
      <PrimaryButton
        title="מחיקת העמדה"
        variant="danger"
        icon={{ ios: 'trash.fill', android: 'delete', web: 'delete' }}
        onPress={() => setOpen(true)}
      />
      <Dialog visible={open} title="למחוק את העמדה?" onClose={close}>
        <Text style={dialogStyles.text}>
          {`"${station.name}" תימחק לצמיתות ואי אפשר לבטל. יימחקו גם השעות, הטופס, התמונות, וכל הבקשות, הצ׳אטים וההיסטוריה של העמדה, אצלך ואצל הנהגים.`}
        </Text>
        {station.waiting ? <Text style={dialogStyles.muted}>{`${station.waiting} נהגים ממתינים בתור. הם יקבלו עדכון שהעמדה הוסרה.`}</Text> : null}
        {station.is_busy ? <Message text="נהג בדרך לעמדה או מטעין בה עכשיו. אפשר למחוק אחרי שהטעינה תסתיים." /> : null}
        <Message text={error} />
        <PrimaryButton title="כן, למחוק לצמיתות" variant="danger" onPress={confirm} loading={deleting} />
        <PrimaryButton title="ביטול" variant="outline" onPress={close} />
      </Dialog>
    </View>
  );
}

// ---------- פתיחה וסגירה ----------
function OpenClose({ station, onChanged }: { station: MyStation; onChanged: () => void }) {
  const [saving, setSaving] = useState<ManualState | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const { run } = useBusy();

  async function choose(state: ManualState) {
    setFeedback(null);
    setSaving(state);
    try {
      await run(() => setManualState(station.id, state));
      onChanged();
    } catch (e) {
      setFeedback({ text: (e as Error).message, kind: 'error' });
    } finally {
      setSaving(null);
    }
  }

  const options: { state: ManualState; label: string }[] = [
    { state: 'auto', label: 'לפי השעות' },
    { state: 'open', label: 'פתוחה עכשיו' },
    { state: 'closed', label: 'סגורה עכשיו' },
  ];
  return (
    <Section icon={{ ios: 'power', android: 'power_settings_new', web: 'power_settings_new' }} title="פתיחה וסגירה">
      <Text style={s.muted}>פתיחה או סגירה ידנית גוברת על השעות הקבועות, עד שתחזירו ל"לפי השעות".</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((o) => (
          <Chip key={o.state} label={saving === o.state ? '…' : o.label} active={station.manual_state === o.state} onPress={() => choose(o.state)} />
        ))}
      </View>
      {station.is_busy ? <Message text="נהג בדרך לעמדה או מטעין בה, ולכן אי אפשר לסגור אותה עכשיו." /> : null}
      <Message text={feedback?.text ?? null} kind={feedback?.kind} />
    </Section>
  );
}

// ---------- שעות קבועות ----------
type DayDraft = { on: boolean; opens: string; closes: string };

function HoursEditor({ stationId, onSaved }: { stationId: string; onSaved: () => void }) {
  const [days, setDays] = useState<DayDraft[] | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const { run } = useBusy();

  useEffect(() => {
    getHours(stationId)
      .then((hours) =>
        setDays(
          WEEKDAYS.map((_, weekday) => {
            const h = hours.find((x) => x.weekday === weekday);
            return h ? { on: true, opens: h.opens, closes: h.closes } : { on: false, opens: '08:00', closes: '20:00' };
          }),
        ),
      )
      .catch((e) => setFeedback({ text: e.message, kind: 'error' }));
  }, [stationId]);

  if (!days) return null;
  const update = (i: number, change: Partial<DayDraft>) => {
    setFeedback(null);
    setDays((d) => d!.map((day, j) => (j === i ? { ...day, ...change } : day)));
  };

  async function save() {
    const hours: DayHours[] = [];
    for (const [weekday, d] of days!.entries()) {
      if (!d.on) continue;
      if (!TIME.test(d.opens) || !TIME.test(d.closes)) return setFeedback({ text: `יום ${WEEKDAYS[weekday]}: כתבו שעה כמו 08:00.`, kind: 'error' });
      if (d.closes <= d.opens) return setFeedback({ text: `יום ${WEEKDAYS[weekday]}: שעת הסגירה צריכה להיות אחרי הפתיחה.`, kind: 'error' });
      hours.push({ weekday, opens: d.opens, closes: d.closes });
    }
    setSaving(true);
    try {
      await run(() => saveHours(stationId, hours), 'שומרים את השעות…');
      setFeedback({ text: 'השעות נשמרו.', kind: 'success' });
      onSaved();
    } catch (e) {
      setFeedback({ text: (e as Error).message, kind: 'error' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Section icon={{ ios: 'clock.fill', android: 'schedule', web: 'schedule' }} title="שעות פתיחה קבועות">
      {days.map((d, i) => (
        <View key={i} style={s.dayRow}>
          <Switch value={d.on} onValueChange={(on) => update(i, { on })} accessibilityLabel={`פתוחה ביום ${WEEKDAYS[i]}`} trackColor={{ true: colors.primary }} />
          <Text style={[s.dayName, !d.on && { color: colors.muted }]}>{WEEKDAYS[i]}</Text>
          {d.on ? (
            <>
              <TimeInput label={`פתיחה ביום ${WEEKDAYS[i]}`} value={d.opens} onChange={(opens) => update(i, { opens })} />
              <Text style={s.muted}>עד</Text>
              <TimeInput label={`סגירה ביום ${WEEKDAYS[i]}`} value={d.closes} onChange={(closes) => update(i, { closes })} />
            </>
          ) : (
            <Text style={[s.muted, { flex: 1 }]}>סגורה</Text>
          )}
        </View>
      ))}
      <Message text={feedback?.text ?? null} kind={feedback?.kind} />
      <PrimaryButton title="שמירת השעות" variant="outline" onPress={save} loading={saving} />
    </Section>
  );
}

function TimeInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <TextInput
      accessibilityLabel={label}
      value={value}
      onChangeText={onChange}
      placeholder="08:00"
      maxLength={5}
      inputMode="numeric"
      style={s.time}
    />
  );
}

// ---------- הטופס לנהגים ----------
type AnswerDraft = { text: string; photoPath: string | null; photoUrl: string | null };

function FormEditor({ stationId, onSaved }: { stationId: string; onSaved: () => void }) {
  const [questions, setQuestions] = useState<FormQuestion[] | null>(null);
  const [drafts, setDrafts] = useState<Record<string, AnswerDraft>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const { run } = useBusy();

  useEffect(() => {
    Promise.all([listQuestions(), getAnswers(stationId)])
      .then(async ([qs, answers]) => {
        const entries = await Promise.all(
          qs.map(async (q) => {
            const a = answers.find((x) => x.question_id === q.id);
            return [q.id, { text: a?.answer_text ?? '', photoPath: a?.photo_path ?? null, photoUrl: a?.photo_path ? await formPhotoUrl(a.photo_path) : null }] as const;
          }),
        );
        setDrafts(Object.fromEntries(entries));
        setQuestions(qs);
      })
      .catch((e) => setFeedback({ text: e.message, kind: 'error' }));
  }, [stationId]);

  if (!questions) return null;
  const set = (qid: string, change: Partial<AnswerDraft>) => {
    setFeedback(null);
    setDrafts((d) => ({ ...d, [qid]: { ...d[qid], ...change } }));
  };

  async function pickPhoto(q: FormQuestion) {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (result.canceled) return;
    const asset = result.assets[0];
    const type = asset.mimeType ?? 'image/jpeg';
    if (!PHOTO_TYPES.includes(type) || (asset.fileSize ?? 0) > 5 * 1024 * 1024) {
      return setFeedback({ text: 'אפשר JPG, PNG או WebP עד 5MB.', kind: 'error' });
    }
    setUploading(q.id);
    try {
      const path = await run(() => uploadFormPhoto(stationId, asset.uri, type), 'מעלים תמונה…');
      set(q.id, { photoPath: path, photoUrl: asset.uri });
    } catch (e) {
      setFeedback({ text: (e as Error).message, kind: 'error' });
    } finally {
      setUploading(null);
    }
  }

  async function save() {
    const missing = questions!.filter((q) => q.required && !drafts[q.id]?.text.trim() && !drafts[q.id]?.photoPath);
    if (missing.length) return setFeedback({ text: `חובה לענות: ${missing.map((q) => q.text).join(', ')}`, kind: 'error' });
    setSaving(true);
    try {
      await run(async () => {
        for (const q of questions!) {
          const d = drafts[q.id];
          const answer: FormAnswer = { question_id: q.id, answer_text: d?.text.trim() || null, photo_path: d?.photoPath ?? null };
          if (answer.answer_text || answer.photo_path) await saveAnswer(stationId, answer);
          else await deleteAnswer(stationId, q.id);
        }
      }, 'שומרים את הטופס…');
      setFeedback({ text: 'הטופס נשמר. נהגים שתאשרו יקבלו אותו יחד עם חלון ההגעה.', kind: 'success' });
      onSaved();
    } catch (e) {
      setFeedback({ text: (e as Error).message, kind: 'error' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Section icon={{ ios: 'doc.text.fill', android: 'description', web: 'description' }} title="הטופס לנהגים">
      <Text style={s.muted}>ממלאים פעם אחת. כל נהג שתאשרו יקבל את הפרטים האלה יחד עם חלון ההגעה. שאלות עם * הן חובה.</Text>
      {questions.map((q) => {
        const d = drafts[q.id];
        return q.kind === 'photo' ? (
          <View key={q.id} style={{ gap: 6 }}>
            <Text style={s.label}>
              {q.text}
              {q.required ? ' *' : ''}
            </Text>
            {d?.photoUrl ? <Image source={{ uri: d.photoUrl }} style={s.photo} accessibilityLabel={q.text} /> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PrimaryButton
                title={d?.photoPath ? 'החלפת תמונה' : 'הוספת תמונה'}
                variant="ghost"
                loading={uploading === q.id}
                onPress={() => pickPhoto(q)}
              />
              {d?.photoPath ? (
                <Pressable accessibilityRole="button" onPress={() => set(q.id, { photoPath: null, photoUrl: null })} style={{ justifyContent: 'center', padding: 8 }}>
                  <Text style={{ color: colors.error, fontWeight: '600' }}>הסרה</Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : (
          <Field
            key={q.id}
            label={`${q.text}${q.required ? ' *' : ''}`}
            value={d?.text ?? ''}
            onChangeText={(text) => set(q.id, { text })}
            maxLength={1000}
            multiline
          />
        );
      })}
      <Message text={feedback?.text ?? null} kind={feedback?.kind} />
      <PrimaryButton title="שמירת הטופס" onPress={save} loading={saving} />
    </Section>
  );
}

function Section({ icon, title, children }: { icon: Parameters<typeof Icon>[0]['name']; title: string; children: React.ReactNode }) {
  return (
    <View style={s.card}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Icon name={icon} size={20} color={colors.primaryDark} />
        <Text style={s.sectionTitle} accessibilityRole="header">
          {title}
        </Text>
      </View>
      {children}
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, gap: 12, ...shadow },
  title: { fontSize: 22, fontWeight: '800', color: colors.text },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.text, flex: 1 },
  muted: { fontSize: 14, color: colors.muted, lineHeight: 20 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text },
  state: { alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 5 },
  stateText: { fontSize: 13, fontWeight: '700' },
  dayRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  dayName: { width: 52, fontSize: 15, fontWeight: '700', color: colors.text },
  time: {
    width: 72,
    height: 40,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.field,
    textAlign: 'center',
    fontSize: 15,
    color: colors.text,
  },
  dangerCard: { borderWidth: 1, borderColor: '#FECDD3' },
  photo: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.md, backgroundColor: colors.field },
});
