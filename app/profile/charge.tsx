// פרטי טעינה מההיסטוריה, לנהג ולבעלים: איפה, מתי, מי, כמה זמן ועלות משוערת, הטופס והצ'אט.
// לנהג: למשל אם שכח משהו אצל הבעלים. לבעלים: למשל אם קרה משהו בזמן הטעינה.
// כתובת מדויקת, טלפון וטופס מוצגים רק אם הנהג יצא לדרך בפועל (הפונקציה charge_details מחליטה).
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { Icon, IconName, Message, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import { ChargeDetails, chargeDetails, chargedMinutes, estimatedCost } from '@/lib/charging/history';
import { STATUS_LABEL, timeText } from '@/lib/charging/requests';
import { formatDuration } from '@/lib/maps/route';
import { CONNECTORS } from '@/lib/stations/stations';

const dateText = (iso: string) =>
  new Date(iso).toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'numeric', year: 'numeric' });

export default function ChargeDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [d, setD] = useState<ChargeDetails | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (id) chargeDetails(id).then(setD).catch((e) => setError(e.message));
  }, [id]);

  if (!d) {
    return (
      <View style={[s.screen, { justifyContent: 'center', padding: 20 }]}>
        {error ? <Message text={error} /> : <ActivityIndicator color={colors.primary} />}
      </View>
    );
  }

  const charged = chargedMinutes(d);
  const asDriver = d.role === 'driver';
  const otherLabel = d.other_role === 'host' ? 'בעל/ת העמדה' : 'הנהג/ת';

  const timeline: { label: string; at: string | null }[] = [
    { label: 'הבקשה נשלחה', at: d.created_at },
    { label: 'הבעלים אישר/ה', at: d.approved_at },
    { label: 'הנהג/ת אישר/ה את הפרטים', at: d.confirmed_at },
    { label: 'יצא/ה לדרך', at: d.trip_started_at },
    { label: 'הגיע/ה לעמדה', at: d.charging_at },
    { label: 'הטעינה הסתיימה', at: d.finished_at },
    { label: STATUS_LABEL[d.status], at: d.ended_at },
  ].filter((t) => t.at);

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content}>
      <View style={s.card}>
        <Text accessibilityRole="header" style={s.title}>
          {d.station.name}
        </Text>
        <Text style={s.muted}>{dateText(d.created_at)}</Text>
        <View style={s.badge}>
          <Text style={s.badgeText}>{STATUS_LABEL[d.status]}</Text>
        </View>
      </View>

      <View style={s.card}>
        <Text style={s.section}>הטעינה</Text>
        <Row icon={{ ios: 'timer', android: 'timer', web: 'timer' }} label="זמן שביקשת" value={formatDuration(d.minutes_requested)} />
        {charged !== null ? <Row icon={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }} label="זמן טעינה בפועל" value={formatDuration(charged)} /> : null}
        {charged !== null ? (
          <Row
            icon={{ ios: 'creditcard', android: 'payments', web: 'payments' }}
            label="עלות משוערת"
            value={`${estimatedCost(charged, d.station.price_per_hour)} ש״ח (${d.station.price_per_hour} ש״ח לשעה)`}
          />
        ) : null}
        {d.window_start && d.window_end ? (
          <Row icon={{ ios: 'clock', android: 'schedule', web: 'schedule' }} label="חלון הגעה" value={`${timeText(d.window_start)}–${timeText(d.window_end)}`} />
        ) : null}
        <Row
          icon={{ ios: 'powerplug', android: 'power', web: 'power' }}
          label="העמדה"
          value={`${CONNECTORS[d.station.connector_type as keyof typeof CONNECTORS] ?? d.station.connector_type} · ${d.station.power_kw} קו״ט`}
        />
      </View>

      <View style={s.card}>
        <Text style={s.section}>מקום ואנשים</Text>
        <Row icon={{ ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' }} label="כתובת" value={d.address ?? d.station.area} />
        {d.other_name ? <Row icon={{ ios: 'person.fill', android: 'person', web: 'person' }} label={otherLabel} value={d.other_name} /> : null}
        {d.other_phone ? (
          <Pressable
            accessibilityRole="link"
            accessibilityLabel={`התקשרות אל ${d.other_name ?? otherLabel}`}
            onPress={() => Linking.openURL(`tel:${d.other_phone}`)}
            style={({ pressed }) => pressed && { opacity: 0.7 }}>
            <Row icon={{ ios: 'phone.fill', android: 'call', web: 'call' }} label="טלפון" value={d.other_phone} link />
          </Pressable>
        ) : null}
        {!d.address && asDriver ? <Text style={s.note}>הכתובת המדויקת ופרטי הקשר מוצגים רק אם יצאת לדרך לעמדה.</Text> : null}
      </View>

      <View style={s.card}>
        <Text style={s.section}>מה קרה ומתי</Text>
        {timeline.map((t) => (
          <View key={t.label} style={s.step}>
            <View style={s.dot} />
            <Text style={s.stepLabel}>{t.label}</Text>
            <Text style={s.stepTime}>{timeText(t.at!)}</Text>
          </View>
        ))}
      </View>

      {asDriver && d.answers.length ? (
        <View style={s.card}>
          <Text style={s.section}>הפרטים מהבעלים</Text>
          {d.answers.map((a) => (
            <View key={a.question} style={{ gap: 2 }}>
              <Text style={s.question}>{a.question}</Text>
              <Text style={s.answer}>{a.answer || (a.photo ? 'צורפה תמונה' : '—')}</Text>
            </View>
          ))}
        </View>
      ) : null}

      {d.messages > 0 ? (
        <PrimaryButton
          title={`הצ׳אט (${d.messages} הודעות)`}
          variant="outline"
          icon={{ ios: 'bubble.left.and.bubble.right', android: 'chat', web: 'chat' }}
          onPress={() => router.push({ pathname: '/chat', params: { id: d.id } })}
        />
      ) : null}
    </ScrollView>
  );
}

function Row({ icon, label, value, link }: { icon: IconName; label: string; value: string; link?: boolean }) {
  return (
    <View style={s.row}>
      <Icon name={icon} size={18} color={colors.primaryDark} />
      <Text style={s.rowLabel}>{label}</Text>
      <Text style={[s.rowValue, link && { color: colors.primaryDark, textDecorationLine: 'underline' }]} selectable>
        {value}
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, maxWidth: 520, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, gap: 10, ...shadow },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.primarySoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4 },
  badgeText: { fontSize: 12, fontWeight: '700', color: colors.primaryDark },
  section: { fontSize: 15, fontWeight: '800', color: colors.text },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowLabel: { fontSize: 14, color: colors.muted, minWidth: 110 },
  rowValue: { flex: 1, fontSize: 14, fontWeight: '600', color: colors.text },
  note: { fontSize: 13, color: colors.muted },
  step: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  stepLabel: { flex: 1, fontSize: 14, color: colors.text },
  stepTime: { fontSize: 14, fontWeight: '700', color: colors.text },
  question: { fontSize: 13, color: colors.muted },
  answer: { fontSize: 15, color: colors.text },
});
