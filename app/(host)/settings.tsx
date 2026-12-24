// הגדרות האירוח (גלגל השיניים בטאב "אירוח"), רק לספק מאומת: איך התור מנוהל (US-110).
// 100% מתחלקים בין שני מדדים: זמן ההגעה של הנהג וזמן הטעינה שביקש. הסכום תמיד 100.
// לפי ההגדרה הזו התור מסודר, ולפיה נקבע המקום של כל מי שנכנס אליו.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useBusy } from '@/components/BusyOverlay';
import { EmptyState, Icon, Message, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import { useCacheValue } from '@/lib/cache';
import { Profile } from '@/lib/profile';
import { DEFAULT_WEIGHTS, getQueueWeights, saveQueueWeights } from '@/lib/stations/hosting';

const STEP = 5;
const PRESETS = [
  { arrival: 100, label: 'רק זמן הגעה' },
  { arrival: 70, label: 'בעיקר הגעה' },
  { arrival: 50, label: 'חצי-חצי' },
  { arrival: 30, label: 'בעיקר טעינה' },
  { arrival: 0, label: 'רק זמן טעינה' },
];

export default function HostSettingsScreen() {
  const profile = useCacheValue<Profile>('profile');
  const busy = useBusy();
  const [arrival, setArrival] = useState<number | null>(null);
  const [saved, setSaved] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ text: string; kind: 'error' | 'success' } | null>(null);

  useEffect(() => {
    getQueueWeights()
      .then((w) => {
        setArrival(w.arrival_weight);
        setSaved(w.arrival_weight);
      })
      .catch(() => {
        setArrival(DEFAULT_WEIGHTS.arrival_weight);
        setMessage({ text: 'לא הצלחנו לטעון את ההגדרות. מוצגת ברירת המחדל.', kind: 'error' });
      });
  }, []);

  if (profile && !profile.is_host) {
    return (
      <View style={s.screen}>
        <EmptyState icon={{ ios: 'lock', android: 'lock', web: 'lock' }} title="רק לספקים מאומתים" text="ניהול התור זמין אחרי אישור כמארח." />
      </View>
    );
  }
  if (arrival === null) {
    return (
      <View style={[s.screen, { justifyContent: 'center' }]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const charge = 100 - arrival;
  const change = (value: number) => {
    setMessage(null);
    setArrival(Math.max(0, Math.min(100, value)));
  };

  async function save() {
    if (arrival === null) return;
    setSaving(true);
    setMessage(null);
    try {
      await busy.run(() => saveQueueWeights({ arrival_weight: arrival, charge_weight: 100 - arrival }), 'שומרים…');
      setSaved(arrival);
      setMessage({ text: 'נשמר. התור של כל העמדות שלך מסודר עכשיו לפי ההגדרה הזו.', kind: 'success' });
    } catch (e) {
      setMessage({ text: (e as Error).message, kind: 'error' });
    } finally {
      setSaving(false);
    }
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <View style={s.card}>
        <Text style={s.title} accessibilityRole="header">
          ניהול התור
        </Text>
        <Text style={s.text}>
          איך לסדר את הנהגים שממתינים בתור? מחלקים 100% בין זמן ההגעה של הנהג לבין זמן הטעינה שביקש. נהג שמגיע מהר
          יותר, או שמבקש לטעון פחות זמן, מקבל מקום גבוה יותר.
        </Text>

        {/* הפס: כמה אחוז לכל מדד */}
        <View style={s.bar} accessibilityLabel={`זמן הגעה ${arrival} אחוז, זמן טעינה ${charge} אחוז`}>
          {arrival > 0 ? <View style={[s.barPart, { flex: arrival, backgroundColor: colors.primaryDark }]} /> : null}
          {charge > 0 ? <View style={[s.barPart, { flex: charge, backgroundColor: '#F59E0B' }]} /> : null}
        </View>

        <Meter
          icon={{ ios: 'car.fill', android: 'directions_car', web: 'directions_car' }}
          label="זמן הגעה"
          value={arrival}
          color={colors.primaryDark}
          onMinus={() => change(arrival - STEP)}
          onPlus={() => change(arrival + STEP)}
        />
        <Meter
          icon={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }}
          label="זמן טעינה מבוקש"
          value={charge}
          color="#B45309"
          onMinus={() => change(arrival + STEP)}
          onPlus={() => change(arrival - STEP)}
        />
        <Text style={s.sum}>סה״כ: {arrival + charge}%</Text>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {PRESETS.map((p) => (
            <Pressable
              key={p.arrival}
              accessibilityRole="button"
              accessibilityState={{ selected: arrival === p.arrival }}
              onPress={() => change(p.arrival)}
              style={[s.preset, arrival === p.arrival && s.presetActive]}>
              <Text style={[s.presetText, arrival === p.arrival && { color: '#fff' }]}>{p.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <Message text={message?.text ?? null} kind={message?.kind} />
      <PrimaryButton title={saved === arrival ? 'נשמר' : 'שמירה'} onPress={save} loading={saving} />
    </ScrollView>
  );
}

function Meter({
  icon,
  label,
  value,
  color,
  onMinus,
  onPlus,
}: {
  icon: Parameters<typeof Icon>[0]['name'];
  label: string;
  value: number;
  color: string;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <View style={s.meter}>
      <Icon name={icon} size={20} color={color} />
      <Text style={s.meterLabel}>{label}</Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`הפחתת ${label}`} disabled={value <= 0} onPress={onMinus} style={[s.stepBtn, value <= 0 && { opacity: 0.4 }]}>
        <Text style={s.stepText}>−</Text>
      </Pressable>
      <Text style={[s.meterValue, { color }]} accessibilityLiveRegion="polite">
        {value}%
      </Text>
      <Pressable accessibilityRole="button" accessibilityLabel={`הוספה ל${label}`} disabled={value >= 100} onPress={onPlus} style={[s.stepBtn, value >= 100 && { opacity: 0.4 }]}>
        <Text style={s.stepText}>+</Text>
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, maxWidth: 520, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 18, gap: 14, ...shadow },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  text: { fontSize: 15, color: colors.muted, lineHeight: 22 },
  bar: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', backgroundColor: colors.border },
  barPart: { height: '100%' },
  meter: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  meterLabel: { flex: 1, fontSize: 16, fontWeight: '700', color: colors.text },
  meterValue: { width: 56, textAlign: 'center', fontSize: 20, fontWeight: '800' },
  stepBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' },
  stepText: { fontSize: 22, fontWeight: '700', color: colors.text },
  sum: { fontSize: 14, fontWeight: '700', color: colors.muted, textAlign: 'center' },
  preset: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: colors.field },
  presetActive: { backgroundColor: colors.primaryDark },
  presetText: { fontSize: 13, fontWeight: '700', color: colors.text },
});
