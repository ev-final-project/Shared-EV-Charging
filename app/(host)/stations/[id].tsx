// הנחיות הספק לעמדה: ימים ושעות פתיחה, משך מקסימלי, ומה חשוב יותר בתור (US-49, US-54, US-110).
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { goBack } from '@/components/nav';
import { Chip, Field, FormScreen, Icon, Message, PrimaryButton, colors, radius, styles } from '@/components/ui';
import { formatDuration } from '@/lib/maps/route';
import { getMyProfile, updateMyProfile } from '@/lib/profile';
import { MyStation, listMyStations, saveRules } from '@/lib/stations/stations';

const DAYS = ['א׳', 'ב׳', 'ג׳', 'ד׳', 'ה׳', 'ו׳', 'שבת'];

const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const toTime = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

export default function StationRulesScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [station, setStation] = useState<MyStation | null>(null);
  const [days, setDays] = useState<number[]>([]);
  const [from, setFrom] = useState(0);
  const [to, setTo] = useState(0);
  const [max, setMax] = useState(0);
  const [weight, setWeight] = useState(0);
  const [phone, setPhone] = useState('');
  const [needsPhone, setNeedsPhone] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([listMyStations(), getMyProfile()])
      .then(([list, me]) => {
        setNeedsPhone(!me.phone);
        const st = list.find((x) => x.id === id);
        if (!st) throw new Error('העמדה לא נמצאה.');
        setStation(st);
        setDays(st.open_days ?? [0, 1, 2, 3, 4, 5, 6]);
        setFrom(toMinutes(st.open_from));
        setTo(toMinutes(st.open_to));
        setMax(st.max_minutes);
        setWeight(st.distance_weight);
      })
      .catch((e) => setError(e.message));
  }, [id]);

  async function save() {
    if (!days.length) return setError('בחרו לפחות יום אחד.');
    if (needsPhone && phone.replace(/\D/g, '').length < 9) return setError('הזינו מספר טלפון תקין.');
    setSaving(true);
    setError(null);
    try {
      if (needsPhone) await updateMyProfile({ phone: phone.trim() });
      await saveRules(id, { open_days: days, open_from: toTime(from), open_to: toTime(to), max_minutes: max, distance_weight: weight });
      goBack('/stations');
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  if (!station) {
    return (
      <View style={[styles.flex, { justifyContent: 'center', padding: 20 }]}>
        {error ? <Message text={error} /> : <ActivityIndicator color={colors.primary} />}
      </View>
    );
  }

  const toggle = (day: number) => setDays((all) => (all.includes(day) ? all.filter((d) => d !== day) : [...all, day].sort()));

  return (
    <FormScreen>
      <Text style={styles.title}>{station.name}</Text>
      {station.open_days ? null : <Message text="העמדה סגורה לנהגים עד שתשמרו כאן ימים ושעות." />}

      <View style={styles.field}>
        <Text style={styles.label}>באילו ימים העמדה פתוחה?</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {DAYS.map((label, day) => (
            <Chip key={label} label={label} active={days.includes(day)} onPress={() => toggle(day)} />
          ))}
        </View>
      </View>
      <Stepper label="פתוחה משעה" value={from} text={toTime(from)} step={30} min={0} max={to - 30} onChange={setFrom} />
      <Stepper label="עד שעה" value={to} text={toTime(to)} step={30} min={from + 30} max={1440} onChange={setTo} />
      <Stepper label="טעינה אחת, לכל היותר" value={max} text={formatDuration(max)} step={30} min={30} max={720} onChange={setMax} />

      <View style={styles.field}>
        <Stepper label="כמה חשוב שהנהג קרוב?" value={weight} text={`${weight}%`} step={5} min={0} max={100} onChange={setWeight} />
        <Text style={{ fontSize: 14, color: colors.muted }}>
          סדר התור: {weight}% קרבה לעמדה, {100 - weight}% טעינה קצרה. כשזמן תפוס מתפנה, הראשון בתור נכנס אוטומטית.
        </Text>
      </View>

      {needsPhone ? (
        <Field label="הטלפון שלך" placeholder="050-1234567" keyboardType="phone-pad" autoComplete="tel" value={phone} onChangeText={setPhone} />
      ) : null}
      <Text style={{ fontSize: 14, color: colors.muted }}>
        ההזמנות מאושרות לבד: נהג מאומת שמזמין זמן פנוי מקבל מיד את הכתובת והטלפון שלך. אפשר לבטל הזמנה במסך האירוח.
      </Text>

      <Message text={error} />
      <PrimaryButton title="שמירה" onPress={save} loading={saving} />
    </FormScreen>
  );
}

type StepperProps = { label: string; value: number; text: string; step: number; min: number; max: number; onChange: (v: number) => void };

function Stepper({ label, value, text, step, min, max, onChange }: StepperProps) {
  const button = (delta: number, name: string, icon: 'add' | 'remove') => {
    const next = value + delta;
    const disabled = next < min || next > max;
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${name}`}
        disabled={disabled}
        onPress={() => onChange(next)}
        style={[s.step, disabled && { opacity: 0.35 }]}>
        <Icon name={{ ios: icon === 'add' ? 'plus' : 'minus', android: icon, web: icon }} size={20} color={colors.primaryDark} />
      </Pressable>
    );
  };
  return (
    <View style={s.row}>
      <Text style={[styles.label, { flex: 1 }]}>{label}</Text>
      {button(-step, 'פחות', 'remove')}
      <Text style={s.value} accessibilityLiveRegion="polite">
        {text}
      </Text>
      {button(step, 'יותר', 'add')}
    </View>
  );
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  step: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  value: { minWidth: 76, textAlign: 'center', fontSize: 16, fontWeight: '700', color: colors.text },
});
