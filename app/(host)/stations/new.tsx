// הוספת עמדה: פרטים, מיקום ותמונות, אחר כך הטופס לנהגים, ואז בדיקה ופרסום (US-44 עד US-48, US-50).
// הטופס הוא שלב חובה: בלי תשובות לשאלות החובה נהגים לא יכולים לבקש לטעון, ולכן לא מפרסמים בלעדיו.
import * as ImagePicker from 'expo-image-picker';
import { Stack, router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';

import { useBusy } from '@/components/BusyOverlay';
import { MapPicker, PickedPlace } from '@/components/MapPicker';
import { BackButton } from '@/components/nav';
import { Chip, EmptyState, Field, FormScreen, Message, PrimaryButton, colors, radius, styles } from '@/components/ui';
import { peek } from '@/lib/cache';
import { Profile, getMyProfile } from '@/lib/profile';
import { FormQuestion, listQuestions, saveAnswer, uploadFormPhoto } from '@/lib/stations/hosting';
import {
  CONNECTORS,
  Connector,
  StationDetails,
  addPhoto,
  createStation,
  publishStation,
  saveLocation,
  updateStation,
} from '@/lib/stations/stations';

const MAX_PHOTOS = 5;
const MAX_BYTES = 5 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

type Photo = { uri: string; mimeType: string; uploaded?: boolean };
// תשובה לשאלה בטופס. תמונה נבחרת מקומית ומועלית רק בפרסום (צריך קודם מזהה עמדה); path אחרי שהועלתה.
type Answer = { text: string; photo: (Photo & { path?: string }) | null };

const EMPTY = { name: '', description: '', area: '', power: '', price: '' };

// "7,5" ו-"7.5" תקינים; שדה ריק אינו מספר.
const toNumber = (text: string) => (text.trim() ? Number(text.trim().replace(',', '.')) : NaN);

export default function NewStationScreen() {
  const busy = useBusy();
  const [isHost, setIsHost] = useState<boolean | null>(() => peek<Profile>('profile')?.is_host ?? null);
  const [form, setForm] = useState(EMPTY);
  const [connector, setConnector] = useState<Connector>('type2');
  // הכתובת מ-Google ומיקום העמדה.
  const [place, setPlace] = useState<PickedPlace | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  // אם השמירה נכשלה באמצע, ניסיון נוסף ממשיך באותה טיוטה ולא יוצר עמדה כפולה.
  const [stationId, setStationId] = useState<string | null>(null);
  const [step, setStep] = useState<'edit' | 'form' | 'review' | 'done'>('edit');
  const [questions, setQuestions] = useState<FormQuestion[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      getMyProfile()
        .then((p) => setIsHost(p.is_host))
        .catch(() => setError('לא הצלחנו לטעון את הפרופיל. נסו שוב.'));
    }, []),
  );

  useEffect(() => {
    listQuestions()
      .then(setQuestions)
      .catch(() => setQuestions(null));
  }, []);

  const answer = (qid: string): Answer => answers[qid] ?? { text: '', photo: null };
  const setAnswer = (qid: string, change: Partial<Answer>) => {
    setError(null);
    setAnswers((all) => ({ ...all, [qid]: { ...answer(qid), ...change } }));
  };
  const answered = (q: FormQuestion) => !!answer(q.id).text.trim() || !!answer(q.id).photo;

  const set = (key: keyof typeof EMPTY) => (text: string) => setForm((f) => ({ ...f, [key]: text }));

  const details: StationDetails = {
    name: form.name.trim(),
    description: form.description.trim() || null,
    area: form.area.trim(),
    connector_type: connector,
    power_kw: toNumber(form.power),
    price_per_hour: toNumber(form.price),
  };

  // אותם גבולות כמו במסד הנתונים.
  function validate(): string | null {
    if (details.name.length < 2) return 'הזינו שם לעמדה.';
    if (!place) return 'בחרו את כתובת העמדה מהרשימה של Google Maps.';
    if (details.area.length < 2) return 'הזינו עיר או שכונה.';
    if (!(details.power_kw >= 0.1 && details.power_kw <= 400)) return 'הזינו הספק בין 0.1 ל-400 קילוואט.';
    if (!(details.price_per_hour >= 0 && details.price_per_hour <= 1000)) return 'הזינו מחיר בין 0 ל-1000 ש"ח לשעה.';
    return null;
  }

  async function pickPhotos() {
    setError(null);
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      selectionLimit: MAX_PHOTOS - photos.length,
      quality: 0.7,
    });
    if (result.canceled) return;
    const valid = result.assets.filter(
      (a) => PHOTO_TYPES.includes(a.mimeType ?? 'image/jpeg') && (a.fileSize ?? 0) <= MAX_BYTES,
    );
    if (valid.length < result.assets.length) setError('חלק מהתמונות לא נוספו. אפשר JPG, PNG או WebP עד 5MB.');
    setPhotos((p) =>
      [...p, ...valid.map((a) => ({ uri: a.uri, mimeType: a.mimeType ?? 'image/jpeg' }))].slice(0, MAX_PHOTOS),
    );
  }

  function toForm() {
    const problem = validate();
    setError(problem);
    if (!problem) setStep('form');
  }

  function review() {
    if (!questions) return setError('לא הצלחנו לטעון את שאלות הטופס. בדקו את החיבור ונסו שוב.');
    const missing = questions.filter((q) => q.required && !answered(q));
    if (missing.length) return setError(`חובה לענות: ${missing.map((q) => q.text).join(', ')}`);
    setError(null);
    setStep('review');
  }

  async function pickAnswerPhoto(q: FormQuestion) {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (result.canceled) return;
    const asset = result.assets[0];
    const type = asset.mimeType ?? 'image/jpeg';
    if (!PHOTO_TYPES.includes(type) || (asset.fileSize ?? 0) > MAX_BYTES) return setError('אפשר JPG, PNG או WebP עד 5MB.');
    setAnswer(q.id, { photo: { uri: asset.uri, mimeType: type } });
  }

  async function publish() {
    if (!place) return;
    setError(null);
    setSaving(true);
    try {
      await busy.run(async () => {
        let id = stationId;
        if (id) await updateStation(id, details);
        else {
          id = await createStation(details);
          setStationId(id);
        }
        await saveLocation(id, { address: place.address, ...place.point, place_id: place.placeId });
        for (const photo of photos.filter((p) => !p.uploaded)) {
          await addPhoto(id, photo.uri, photo.mimeType);
          setPhotos((all) => all.map((p) => (p.uri === photo.uri ? { ...p, uploaded: true } : p)));
        }
        // הטופס לפני הפרסום: כך העמדה מתפרסמת כשהיא כבר מקבלת בקשות.
        for (const q of questions ?? []) {
          const a = answer(q.id);
          let path = a.photo?.path ?? null;
          if (a.photo && !path) {
            path = await uploadFormPhoto(id, a.photo.uri, a.photo.mimeType);
            const uploaded = path;
            setAnswers((all) => ({ ...all, [q.id]: { ...all[q.id], photo: { ...all[q.id].photo!, path: uploaded } } }));
          }
          const text = a.text.trim() || null;
          if (text || path) await saveAnswer(id, { question_id: q.id, answer_text: text, photo_path: path });
        }
        await publishStation(id);
      }, 'מפרסמים את העמדה…');
      // המסך נשאר טעון בטאבים, אז מנקים אותו לעמדה הבאה.
      setForm(EMPTY);
      setConnector('type2');
      setPlace(null);
      setPhotos([]);
      setAnswers({});
      setStationId(null);
      setStep('done');
    } catch {
      setError('העמדה עוד לא פורסמה. בדקו את החיבור ונסו שוב, הפרטים נשמרו במסך.');
    } finally {
      setSaving(false);
    }
  }

  // בשלבי הטופס והבדיקה, החץ חוזר שלב אחד ולא יוצא מהתהליך.
  const header = (
    <Stack.Screen
      options={{
        headerLeft: () => (
          <BackButton
            fallback="/hosting"
            onPress={step === 'review' ? () => setStep('form') : step === 'form' ? () => setStep('edit') : undefined}
          />
        ),
      }}
    />
  );

  if (isHost === null) {
    return (
      <View style={[styles.flex, { justifyContent: 'center', padding: 20 }]}>
        {error ? <Message text={error} /> : <ActivityIndicator color={colors.primary} />}
      </View>
    );
  }

  if (!isHost) {
    return (
      <View style={styles.flex}>
        <EmptyState
          icon={{ ios: 'lock', android: 'lock', web: 'lock' }}
          title="נדרש אישור מארח"
          text="אפשר להוסיף עמדה אחרי שמנהל המערכת מאשר אתכם כמארחים."
        />
      </View>
    );
  }

  if (step === 'done') {
    return (
      <FormScreen>
        {header}
        <Text style={styles.title}>העמדה פורסמה</Text>
        <Text style={styles.subtitle}>נהגים יראו את האזור, ולא את הכתובת המדויקת. כשהעמדה פתוחה, אפשר לבקש בה לטעון.</Text>
        <PrimaryButton title="לעמדות שלי" onPress={() => { setStep('edit'); router.replace('/hosting'); }} />
        <PrimaryButton title="הוספת עמדה נוספת" variant="outline" onPress={() => setStep('edit')} />
      </FormScreen>
    );
  }

  if (step === 'review') {
    const rows: [string, string][] = [
      ['שם', details.name],
      ['אזור (גלוי לכולם)', details.area],
      ['כתובת (פרטית)', place?.address ?? ''],
      ['סוג שקע', CONNECTORS[connector]],
      ['הספק', `${details.power_kw} קילוואט`],
      ['מחיר לשעה', `${details.price_per_hour} ש"ח`],
      ['תמונות', String(photos.length)],
      ['הטופס לנהגים', `${(questions ?? []).filter(answered).length} תשובות`],
    ];
    return (
      <FormScreen>
        {header}
        <Steps current={3} />
        <Text style={styles.title}>בדיקה לפני פרסום</Text>
        {rows.map(([label, value]) => (
          <Text key={label} style={{ fontSize: 16, color: colors.text }}>
            <Text style={styles.label}>{label}: </Text>
            {value}
          </Text>
        ))}
        {details.description ? <Text style={{ fontSize: 15, color: colors.muted }}>{details.description}</Text> : null}
        <Message text={error} />
        <PrimaryButton title="פרסום העמדה" onPress={publish} loading={saving} />
        {saving ? null : <PrimaryButton title="חזרה לטופס" variant="outline" onPress={() => setStep('form')} />}
      </FormScreen>
    );
  }

  if (step === 'form') {
    return (
      <FormScreen>
        {header}
        <Steps current={2} />
        <Text style={styles.title}>הטופס לנהגים</Text>
        <Text style={{ fontSize: 14, color: colors.muted, lineHeight: 20 }}>
          כל נהג שתאשרו יקבל את הפרטים האלה יחד עם חלון ההגעה. בלי תשובות לשאלות החובה (*) נהגים לא יוכלו לבקש לטעון. אפשר לשנות בכל עת בניהול העמדה.
        </Text>
        {questions === null ? (
          <ActivityIndicator color={colors.primary} />
        ) : questions.length === 0 ? (
          <Text style={{ fontSize: 15, color: colors.muted }}>אין כרגע שאלות בטופס. אפשר להמשיך.</Text>
        ) : (
          questions.map((q) => {
            const a = answer(q.id);
            const label = `${q.text}${q.required ? ' *' : ''}`;
            return q.kind === 'photo' ? (
              <View key={q.id} style={{ gap: 6 }}>
                <Text style={styles.label}>{label}</Text>
                {a.photo ? (
                  <Image source={{ uri: a.photo.uri }} style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.md }} accessibilityLabel={q.text} />
                ) : null}
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <PrimaryButton title={a.photo ? 'החלפת תמונה' : 'הוספת תמונה'} variant="ghost" onPress={() => pickAnswerPhoto(q)} />
                  {a.photo ? (
                    <Pressable accessibilityRole="button" onPress={() => setAnswer(q.id, { photo: null })} style={{ justifyContent: 'center', padding: 8 }}>
                      <Text style={{ color: colors.error, fontWeight: '600' }}>הסרה</Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ) : (
              <Field key={q.id} label={label} value={a.text} onChangeText={(text) => setAnswer(q.id, { text })} maxLength={1000} multiline />
            );
          })
        )}
        <Message text={error} />
        <PrimaryButton title="המשך לבדיקה" onPress={review} />
        <PrimaryButton title="חזרה לפרטי העמדה" variant="outline" onPress={() => setStep('edit')} />
      </FormScreen>
    );
  }

  return (
    <FormScreen>
      {header}
      <Steps current={1} />
      <Field label="שם העמדה" placeholder="למשל: עמדה בחניה פרטית" value={form.name} onChangeText={set('name')} maxLength={80} />
      <Field label="תיאור (לא חובה, גלוי לכולם)" placeholder="מה כדאי לדעת על העמדה, בלי כתובת" value={form.description} onChangeText={set('description')} maxLength={1000} multiline />
      <MapPicker
        value={place}
        onChange={(picked) => {
          setPlace(picked);
          // העיר או השכונה מתמלאות מ-Google, ואפשר לשנות.
          if (picked && picked.placeId !== place?.placeId) setForm((f) => ({ ...f, area: picked.area || f.area }));
        }}
      />
      <Field label="עיר או שכונה (גלוי לכולם)" placeholder="מתמלא מהכתובת" value={form.area} onChangeText={set('area')} maxLength={80} />

      <View style={styles.field}>
        <Text style={styles.label}>סוג שקע</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {(Object.keys(CONNECTORS) as Connector[]).map((key) => (
            <Chip key={key} label={CONNECTORS[key]} active={connector === key} onPress={() => setConnector(key)} />
          ))}
        </View>
      </View>
      <Field label="הספק (קילוואט)" placeholder="11" keyboardType="decimal-pad" value={form.power} onChangeText={set('power')} />
      <Field label='מחיר לשעה (ש"ח)' placeholder="15" keyboardType="decimal-pad" value={form.price} onChangeText={set('price')} />

      <View style={styles.field}>
        <Text style={styles.label}>תמונות (עד {MAX_PHOTOS})</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {photos.map((photo, i) => (
            <View key={photo.uri} style={{ gap: 4, alignItems: 'center' }}>
              <Image source={{ uri: photo.uri }} style={{ width: 88, height: 88, borderRadius: radius.sm }} accessibilityLabel={`תמונה ${i + 1}`} />
              {photo.uploaded ? null : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`הסרת תמונה ${i + 1}`}
                  hitSlop={8}
                  onPress={() => setPhotos((p) => p.filter((x) => x.uri !== photo.uri))}>
                  <Text style={{ color: colors.error, fontSize: 13 }}>הסרה</Text>
                </Pressable>
              )}
            </View>
          ))}
        </View>
        {photos.length < MAX_PHOTOS ? <PrimaryButton title="הוספת תמונות" variant="ghost" onPress={pickPhotos} /> : null}
      </View>

      <Message text={error} />
      <PrimaryButton title="המשך לטופס לנהגים" onPress={toForm} />
    </FormScreen>
  );
}

// איפה אני בתהליך: 1 פרטים, 2 הטופס לנהגים, 3 בדיקה ופרסום.
function Steps({ current }: { current: 1 | 2 | 3 }) {
  const names = ['פרטי העמדה', 'הטופס לנהגים', 'בדיקה ופרסום'];
  return (
    <View style={{ gap: 8 }} accessibilityLabel={`שלב ${current} מתוך ${names.length}: ${names[current - 1]}`}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {names.map((_, i) => (
          <View
            key={i}
            style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < current ? colors.primary : colors.border }}
          />
        ))}
      </View>
      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted }}>
        שלב {current} מתוך {names.length}: {names[current - 1]}
      </Text>
    </View>
  );
}
