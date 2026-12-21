// הוספת עמדה: פרטים, מיקום ותמונות, ואז בדיקה ופרסום (US-44 עד US-48, US-50).
import * as ImagePicker from 'expo-image-picker';
import { Stack, router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';

import { MapPicker, Point } from '@/components/MapPicker';
import { BackButton } from '@/components/nav';
import { Chip, EmptyState, Field, FormScreen, Message, PrimaryButton, colors, radius, styles } from '@/components/ui';
import { peek } from '@/lib/cache';
import { Profile, getMyProfile } from '@/lib/profile';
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

const EMPTY = { name: '', description: '', area: '', address: '', power: '', price: '' };

// "7,5" ו-"7.5" תקינים; שדה ריק אינו מספר.
const toNumber = (text: string) => (text.trim() ? Number(text.trim().replace(',', '.')) : NaN);

export default function NewStationScreen() {
  const [isHost, setIsHost] = useState<boolean | null>(() => peek<Profile>('profile')?.is_host ?? null);
  const [form, setForm] = useState(EMPTY);
  const [connector, setConnector] = useState<Connector>('type2');
  const [point, setPoint] = useState<Point | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  // אם השמירה נכשלה באמצע, ניסיון נוסף ממשיך באותה טיוטה ולא יוצר עמדה כפולה.
  const [stationId, setStationId] = useState<string | null>(null);
  const [publishedId, setPublishedId] = useState<string | null>(null);
  const [step, setStep] = useState<'edit' | 'review' | 'done'>('edit');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      getMyProfile()
        .then((p) => setIsHost(p.is_host))
        .catch(() => setError('לא הצלחנו לטעון את הפרופיל. נסו שוב.'));
    }, []),
  );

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
    if (details.area.length < 2) return 'הזינו עיר או שכונה.';
    if (form.address.trim().length < 2) return 'הזינו כתובת מלאה.';
    if (!(details.power_kw >= 0.1 && details.power_kw <= 400)) return 'הזינו הספק בין 0.1 ל-400 קילוואט.';
    if (!(details.price_per_hour >= 0 && details.price_per_hour <= 1000)) return 'הזינו מחיר בין 0 ל-1000 ש"ח לשעה.';
    if (!point) return 'בחרו את מיקום העמדה על המפה.';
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

  function review() {
    const problem = validate();
    setError(problem);
    if (!problem) setStep('review');
  }

  async function publish() {
    if (!point) return;
    setError(null);
    setSaving(true);
    try {
      let id = stationId;
      if (id) await updateStation(id, details);
      else {
        id = await createStation(details);
        setStationId(id);
      }
      await saveLocation(id, { address: form.address.trim(), ...point });
      for (const photo of photos.filter((p) => !p.uploaded)) {
        await addPhoto(id, photo.uri, photo.mimeType);
        setPhotos((all) => all.map((p) => (p.uri === photo.uri ? { ...p, uploaded: true } : p)));
      }
      await publishStation(id);
      // המסך נשאר טעון בטאבים, אז מנקים אותו לעמדה הבאה.
      setForm(EMPTY);
      setConnector('type2');
      setPoint(null);
      setPhotos([]);
      setStationId(null);
      setPublishedId(id);
      setStep('done');
    } catch {
      setError('העמדה עוד לא פורסמה. בדקו את החיבור ונסו שוב, הפרטים נשמרו במסך.');
    } finally {
      setSaving(false);
    }
  }

  // בשלב הבדיקה, החץ חוזר לעריכה ולא יוצא מהתהליך.
  const header = (
    <Stack.Screen
      options={{
        headerLeft: () => <BackButton fallback="/hosting" onPress={step === 'review' ? () => setStep('edit') : undefined} />,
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
        <Text style={styles.subtitle}>נהגים יראו את האזור, ולא את הכתובת המדויקת. נשאר להגדיר ימים ושעות, ועד אז העמדה סגורה.</Text>
        <PrimaryButton
          title="הגדרת שעות והנחיות"
          onPress={() => {
            setStep('edit');
            router.replace({ pathname: '/stations/[id]', params: { id: publishedId! } });
          }}
        />
        <PrimaryButton title="הוספת עמדה נוספת" variant="outline" onPress={() => setStep('edit')} />
      </FormScreen>
    );
  }

  if (step === 'review') {
    const rows: [string, string][] = [
      ['שם', details.name],
      ['אזור (גלוי לכולם)', details.area],
      ['כתובת (פרטית)', form.address.trim()],
      ['סוג שקע', CONNECTORS[connector]],
      ['הספק', `${details.power_kw} קילוואט`],
      ['מחיר לשעה', `${details.price_per_hour} ש"ח`],
      ['תמונות', String(photos.length)],
    ];
    return (
      <FormScreen>
        {header}
        <Steps current={2} />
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
        {saving ? null : <PrimaryButton title="חזרה לעריכה" variant="outline" onPress={() => setStep('edit')} />}
      </FormScreen>
    );
  }

  return (
    <FormScreen>
      {header}
      <Steps current={1} />
      <Field label="שם העמדה" placeholder="למשל: עמדה בחניה פרטית" value={form.name} onChangeText={set('name')} maxLength={80} />
      <Field label="תיאור (לא חובה, גלוי לכולם)" placeholder="מה כדאי לדעת על העמדה, בלי כתובת" value={form.description} onChangeText={set('description')} maxLength={1000} multiline />
      <Field label="עיר או שכונה (גלוי לכולם)" placeholder="למשל: רמות, באר שבע" value={form.area} onChangeText={set('area')} maxLength={80} />
      <Field label="כתובת מלאה (לא מוצגת לנהגים)" placeholder="רחוב, מספר ועיר" value={form.address} onChangeText={set('address')} maxLength={200} />
      <MapPicker value={point} onChange={setPoint} />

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
      <PrimaryButton title="המשך לבדיקה" onPress={review} />
    </FormScreen>
  );
}

// איפה אני בתהליך: 1 פרטים, 2 בדיקה ופרסום.
function Steps({ current }: { current: 1 | 2 }) {
  const names = ['פרטי העמדה', 'בדיקה ופרסום'];
  return (
    <View style={{ gap: 8 }} accessibilityLabel={`שלב ${current} מתוך 2: ${names[current - 1]}`}>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {names.map((_, i) => (
          <View
            key={i}
            style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < current ? colors.primary : colors.border }}
          />
        ))}
      </View>
      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted }}>
        שלב {current} מתוך 2: {names[current - 1]}
      </Text>
    </View>
  );
}
