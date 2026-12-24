// בקשה להפוך למארח: כתובת הבית, תמונת המטען ומסמך תומך. האירוח נפתח רק אחרי אישור אדמין (US-99).
// אפשר להגיש רק אחרי אימות זהות; המסד אוכף את זה, והמסך רק מסביר.
import { Stack, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { useBusy } from '@/components/BusyOverlay';
import { goBack } from '@/components/nav';
import { Field, FormScreen, Message, PrimaryButton, colors, radius } from '@/components/ui';
import { HostingStatus, MAX_FILES, PickedDoc, getHostingStatus, pickDocuments, submitRequest } from '@/lib/verification/verification';

const backToHosting = () => goBack('/hosting');

export default function BecomeHostScreen() {
  const busy = useBusy();
  const [status, setStatus] = useState<HostingStatus | null>(null);
  const [address, setAddress] = useState('');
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
    if (!address.trim()) return setError('הזינו את הכתובת שבה נמצאת העמדה.');
    if (address.trim().length > 200) return setError('הכתובת ארוכה מדי.');
    if (docs.length === 0) return setError('הוסיפו לפחות תמונה של המטען.');
    setError(null);
    setSending(true);
    try {
      await busy.run(() => submitRequest('host', docs, address), 'שולחים…');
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

  const blocked = !status.identityVerified
    ? 'קודם צריך לאמת זהות. אפשר לעשות את זה בטאב "אירוח".'
    : status.isHost
      ? 'אתם כבר מארחים.'
      : status.hostRequest?.status === 'pending'
        ? 'כבר שלחת בקשה, והיא ממתינה לאדמין.'
        : null;
  if (blocked) {
    return (
      <FormScreen>
        <Text style={s.text}>{blocked}</Text>
        <PrimaryButton title="חזרה לאירוח" onPress={backToHosting} />
      </FormScreen>
    );
  }

  const rejected = status.hostRequest?.status === 'rejected' ? status.hostRequest : null;
  return (
    <FormScreen>
      <Stack.Screen options={{ title: rejected ? 'בקשת אירוח: שליחה מחדש' : 'בקשה להפוך למארח' }} />
      <Text style={s.lead}>משתפים את עמדת הטעינה שבבית.</Text>
      {rejected?.reason ? (
        <View style={s.reason}>
          <Text style={s.reasonLabel}>למה הבקשה הקודמת נדחתה</Text>
          <Text style={s.text}>{rejected.reason}</Text>
        </View>
      ) : null}

      <Field
        label="כתובת העמדה"
        placeholder="רחוב, מספר ועיר"
        value={address}
        onChangeText={setAddress}
        maxLength={200}
        autoComplete="street-address"
      />
      <Text style={s.text}>מעלים תמונה של המטען, ואם יש גם מסמך שמראה שהכתובת שלכם (למשל חשבון חשמל).</Text>
      <Text style={s.note}>הכתובת המדויקת לא מוצגת לנהגים עד שהזמנה מאושרת.</Text>

      <DocList docs={docs} onRemove={(uri) => setDocs((d) => d.filter((x) => x.uri !== uri))} />
      {docs.length < MAX_FILES ? (
        <PrimaryButton title={docs.length ? 'הוספת עוד תמונה' : 'בחירת תמונות'} variant="ghost" onPress={pick} />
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
          <Image source={{ uri: doc.uri }} style={s.thumb} accessibilityLabel={`תמונה ${i + 1}`} />
          <Pressable accessibilityRole="button" accessibilityLabel={`הסרת תמונה ${i + 1}`} hitSlop={8} onPress={() => onRemove(doc.uri)}>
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
