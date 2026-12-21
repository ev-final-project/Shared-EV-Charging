// עמדה ביתית וטופס ההזמנה: יום, שעה, משך ומחיר (US-26, US-27, US-29 עד US-31, US-103, US-108).
// זמן פנוי מאושר מיד. לזמן תפוס נכנסים לתור, והתור מתקדם לבד.
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';

import { innerStackOptions } from '@/components/nav';
import { Chip, Field, Message, PrimaryButton, colors, radius, shadow, styles } from '@/components/ui';
import { Slot, createBooking, dayKey, dayText, stationSlots, timeText } from '@/lib/bookings/bookings';
import { formatDuration } from '@/lib/maps/route';
import { Profile, getMyProfile, updateMyProfile } from '@/lib/profile';
import { CONNECTORS, StationInfo, getStation } from '@/lib/stations/stations';
import { myCoords } from '@/lib/useNearbyStations';

const DAYS_AHEAD = 14;
const DURATIONS = [30, 60, 90, 120, 180, 240, 360, 480, 720];

// הימים הקרובים שבהם העמדה פתוחה. שעת הצהריים מונעת טעות של יום בגלל אזור זמן או שעון קיץ.
function openDates(openDays: number[] | null): Date[] {
  const noon = Date.parse(`${dayKey(new Date())}T12:00:00Z`);
  return Array.from({ length: DAYS_AHEAD }, (_, i) => new Date(noon + i * 86_400_000)).filter((d) => openDays?.includes(d.getUTCDay()));
}

export default function StationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [station, setStation] = useState<StationInfo | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [day, setDay] = useState<Date | null>(null);
  const [slots, setSlots] = useState<Slot[] | null>(null);
  const [start, setStart] = useState<string | null>(null);
  const [wanted, setWanted] = useState(60);
  const [phone, setPhone] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([getStation(id), getMyProfile()])
      .then(([st, me]) => {
        setStation(st);
        setProfile(me);
        setDay(openDates(st.open_days)[0] ?? null);
      })
      .catch((e) => setError(e.message));
  }, [id]);

  useEffect(() => {
    setSlots(null);
    setStart(null);
    if (!day) return;
    let cancelled = false;
    stationSlots(id, dayKey(day))
      .then((list) => !cancelled && setSlots(list))
      .catch((e) => !cancelled && setError(e.message));
    return () => {
      cancelled = true;
    };
  }, [id, day]);

  const header = <Stack.Screen options={{ ...innerStackOptions('/'), headerShown: true, title: station?.name ?? 'עמדה' }} />;

  if (!station || !profile) {
    return (
      <View style={[styles.flex, { justifyContent: 'center', padding: 20 }]}>
        {header}
        {error ? <Message text={error} /> : <ActivityIndicator color={colors.primary} />}
      </View>
    );
  }

  // המשכים שנכנסים עד הסגירה, החל מהשעה שנבחרה.
  const index = slots?.findIndex((x) => x.starts_at === start) ?? -1;
  const room = index < 0 ? 0 : (slots!.length - index) * 30;
  const durations = DURATIONS.filter((m) => m <= Math.min(room, station.max_minutes));
  const minutes = durations.includes(wanted) ? wanted : durations[durations.length - 1];
  const taken = index >= 0 && slots!.slice(index, index + minutes / 30).some((x) => x.state === 'busy');
  const dates = openDates(station.open_days);

  async function send() {
    if (!start || !station || !profile) return;
    if (!profile.phone && phone.replace(/\D/g, '').length < 9) return setError('הזינו מספר טלפון תקין.');
    setSending(true);
    setError(null);
    try {
      if (!profile.phone) {
        await updateMyProfile({ phone: phone.trim() });
        setProfile({ ...profile, phone: phone.trim() });
      }
      const me = await myCoords();
      await createBooking({ stationId: station.id, startsAt: start, minutes, ...me, note });
      router.replace('/bookings');
    } catch (e) {
      setError((e as Error).message);
      setSending(false);
    }
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      {header}
      <View style={s.card}>
        {station.photos.length ? (
          <ScrollView horizontal contentContainerStyle={{ gap: 8 }}>
            {station.photos.map((uri, i) => (
              <Image key={uri} source={{ uri }} style={s.photo} accessibilityLabel={`תמונה ${i + 1} של העמדה`} />
            ))}
          </ScrollView>
        ) : null}
        <Text style={s.title} accessibilityRole="header">
          {station.name}
        </Text>
        <Text style={s.muted}>{station.area}. הכתובת המדויקת תיחשף אחרי ההזמנה.</Text>
        <Text style={s.facts}>
          {station.price_per_hour} ₪ לשעה · {station.power_kw} קילוואט · {CONNECTORS[station.connector_type]}
        </Text>
        {station.description ? <Text style={s.muted}>{station.description}</Text> : null}
      </View>

      <View style={s.card}>
        <Text style={s.title} accessibilityRole="header">
          הזמנת טעינה
        </Text>
        {!profile.identity_verified ? (
          <>
            <Text style={s.muted}>כדי להזמין עמדה ביתית צריך קודם לאמת זהות.</Text>
            <PrimaryButton title="אימות זהות" onPress={() => router.push('/verification/upload-id')} />
          </>
        ) : !dates.length ? (
          <Text style={s.muted}>המארח עוד לא הגדיר שעות לעמדה הזו.</Text>
        ) : (
          <>
            <Text style={styles.label}>באיזה יום?</Text>
            <ScrollView horizontal contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>
              {dates.map((d) => (
                <Chip key={dayKey(d)} label={dayText(d)} active={day?.getTime() === d.getTime()} onPress={() => setDay(d)} />
              ))}
            </ScrollView>

            <Text style={styles.label}>משעה</Text>
            {slots === null && !error ? <ActivityIndicator color={colors.primary} /> : null}
            {slots?.length === 0 ? <Text style={s.muted}>לא נשארו שעות ביום הזה. בחרו יום אחר.</Text> : null}
            <View style={s.chips}>
              {slots?.map((x) => (
                <Chip
                  key={x.starts_at}
                  label={x.state === 'busy' ? `${timeText(x.starts_at)} תפוס` : timeText(x.starts_at)}
                  active={start === x.starts_at}
                  onPress={() => setStart(x.starts_at)}
                />
              ))}
            </View>

            {start && minutes ? (
              <>
                <Text style={styles.label}>לכמה זמן? (עד {formatDuration(station.max_minutes)})</Text>
                <View style={s.chips}>
                  {durations.map((m) => (
                    <Chip key={m} label={formatDuration(m)} active={minutes === m} onPress={() => setWanted(m)} />
                  ))}
                </View>
                <Text style={s.muted}>חישוב לפי אחוזי סוללה: המערכת בבנייה - עדכונים בהמשך..</Text>
                {profile.phone ? null : (
                  <Field
                    label="הטלפון שלך (המארח יראה אותו רק כשיש לך הזמנה מאושרת)"
                    placeholder="050-1234567"
                    keyboardType="phone-pad"
                    autoComplete="tel"
                    value={phone}
                    onChangeText={setPhone}
                  />
                )}
                <Field label="הודעה למארח (לא חובה)" placeholder="למשל: סוג הרכב" value={note} onChangeText={setNote} maxLength={300} />
                <View style={s.summary} accessibilityLiveRegion="polite">
                  <Text style={s.facts}>
                    {dayText(start)}, {timeText(start)} עד {timeText(new Date(Date.parse(start) + minutes * 60_000).toISOString())}
                  </Text>
                  <Text style={s.price}>{((station.price_per_hour * minutes) / 60).toFixed(2)} ₪</Text>
                  <Text style={s.muted}>
                    {taken
                      ? 'חלק מהזמן הזה תפוס. אם הוא יתפנה כשתורך הגיע, ההזמנה תאושר לך אוטומטית.'
                      : 'הזמן פנוי. ההזמנה תאושר מיד.'}
                  </Text>
                </View>
              </>
            ) : null}
            <Message text={error} />
            {start ? <PrimaryButton title={taken ? 'כניסה לתור' : 'הזמנת העמדה'} loading={sending} onPress={send} /> : null}
          </>
        )}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  content: { padding: 20, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, gap: 12, ...shadow },
  photo: { width: 160, height: 110, borderRadius: radius.md, backgroundColor: colors.field },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
  facts: { fontSize: 15, fontWeight: '600', color: colors.text },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  summary: { backgroundColor: colors.primarySoft, borderRadius: radius.md, padding: 12, gap: 4 },
  price: { fontSize: 24, fontWeight: '800', color: colors.primaryDark },
});
