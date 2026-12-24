// העלאת תעודה מזהה לאימות זהות, וגם שליחה מחדש אחרי דחייה (US-96, US-98).
// המסמך נשמר בבאקט פרטי: רואים אותו רק המשתמש והאדמין, והוא נמחק אחרי ההחלטה.
import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { useBusy } from '@/components/BusyOverlay';
import { goBack } from '@/components/nav';
import { FormScreen, Message, PrimaryButton, colors, radius } from '@/components/ui';
import { HostingStatus, MAX_FILES, PickedDoc, getHostingStatus, pickDocuments, submitRequest } from '@/lib/verification/verification';

const backToHosting = () => goBack('/hosting');

export default function UploadIdScreen() {
  const busy = useBusy();
  const [status, setStatus] = useState<HostingStatus | null>(null);
  const [docs, setDocs] = useState<PickedDoc[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getHostingStatus().then(setStatus).catch((e) => setError(e.message));
    }, []),
  );

  async function pick() {
    setError(null);
    const { docs: picked, skipped } = await pickDocuments(MAX_FILES - docs.length);
    if (skipped) setError('חלק מהקבצים לא נוספו. אפשר JPG, PNG או WebP עד 10MB.');
    setDocs((d) => [...d, ...picked].slice(0, MAX_FILES));
  }

  async function send() {
    if (docs.length === 0) return setError('הוסיפו לפחות תמונה אחת של התעודה.');
    setError(null);
    setSending(true);
    try {
      await busy.run(() => submitRequest('identity', docs), 'שולחים…');
      backToHosting();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  if (!status) {
    return (
      <FormScreen>
        {error ? <Message text={error} /> : <ActivityIndicator color={colors.primaryDark} accessibilityLabel="טוען" />}
      </FormScreen>
    );
  }

  // הגיעו לכאן בלי צורך (למשל מקישור ישן): מסבירים ומחזירים.
  const blocked = status.identityVerified
    ? 'הזהות שלך כבר מאומתת.'
    : status.identityRequest?.status === 'pending'
      ? 'כבר שלחת מסמך, והוא ממתין לאדמין.'
      : null;
  if (blocked) {
    return (
      <FormScreen>
        <Text style={s.text}>{blocked}</Text>
        <PrimaryButton title="חזרה לאירוח" onPress={backToHosting} />
      </FormScreen>
    );
  }

  const resend = status.identityRequest?.status === 'rejected';
  return (
    <FormScreen>
      <Stack.Screen options={{ title: resend ? 'אימות זהות: שליחה מחדש' : 'אימות זהות' }} />
      <Text style={s.lead}>כדי לארח עמדה, קודם מאמתים זהות.</Text>
      {resend && status.identityRequest?.reason ? (
        <View style={s.reason}>
          <Text style={s.reasonLabel}>למה הבקשה הקודמת נדחתה</Text>
          <Text style={s.text}>{status.identityRequest.reason}</Text>
        </View>
      ) : null}

      <Text style={s.text}>
        מצלמים את תעודת הזהות, משני הצדדים אם צריך. האדמין בודק את המסמך, והוא נמחק מיד אחרי ההחלטה.
      </Text>
      <Text style={s.note}>בשלב הפיתוח מעלים רק מסמך מומצא, לא תעודה אמיתית.</Text>

      <DocList docs={docs} onRemove={(uri) => setDocs((d) => d.filter((x) => x.uri !== uri))} />
      {docs.length < MAX_FILES ? (
        <PrimaryButton title={docs.length ? 'הוספת עוד תמונה' : 'בחירת תמונה של התעודה'} variant="ghost" onPress={pick} />
      ) : null}

      <Message text={error} />
      <PrimaryButton title="שליחה לאישור" onPress={send} loading={sending} />
      <PrimaryButton title="ביטול" variant="outline" onPress={backToHosting} />
    </FormScreen>
  );
}

function DocList({ docs, onRemove }: { docs: PickedDoc[]; onRemove: (uri: string) => void }) {
  if (docs.length === 0) return null;
  return (
    <View style={s.docs}>
      {docs.map((doc, i) => (
        <View key={doc.uri} style={s.doc}>
          <Image source={{ uri: doc.uri }} style={s.thumb} accessibilityLabel={`מסמך ${i + 1}`} />
          <Pressable accessibilityRole="button" accessibilityLabel={`הסרת מסמך ${i + 1}`} hitSlop={8} onPress={() => onRemove(doc.uri)}>
            <Text style={s.remove}>הסרה</Text>
          </Pressable>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  lead: { fontSize: 17, fontWeight: '700', color: colors.text },
  text: { fontSize: 15, color: colors.text, lineHeight: 22 },
  note: { fontSize: 14, color: colors.muted },
  reason: { backgroundColor: '#FFF1F3', borderRadius: radius.sm, padding: 12, gap: 4 },
  reasonLabel: { fontSize: 13, fontWeight: '700', color: colors.error },
  docs: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  doc: { gap: 4, alignItems: 'center' },
  thumb: { width: 96, height: 96, borderRadius: radius.sm, backgroundColor: colors.field },
  remove: { color: colors.error, fontSize: 14, fontWeight: '600' },
});
