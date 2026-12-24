// בקשה אחת: פרטי המגיש, המסמכים, ואישור או דחייה עם סיבה (US-100, US-101).
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, ScrollView, StyleSheet, Text, View } from 'react-native';

import { useBusy } from '@/components/BusyOverlay';
import { goBack } from '@/components/nav';
import { Field, Message, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import {
  KIND_LABEL,
  VerificationRequest,
  deleteDocuments,
  getDocuments,
  getRequest,
  reviewRequest,
} from '@/lib/admin/requests';

export default function AdminRequestDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const busy = useBusy();
  const [request, setRequest] = useState<VerificationRequest | null>(null);
  const [documents, setDocuments] = useState<{ path: string; url: string }[]>([]);
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [decided, setDecided] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getRequest(id)
      .then(async (r) => {
        setRequest(r);
        setDecided(r.status !== 'pending');
        setDocuments(await getDocuments(r.file_paths));
      })
      .catch(() => setError('לא הצלחנו לטעון את הבקשה או את המסמכים.'));
  }, [id]);

  async function removeDocuments() {
    if (!request) return;
    setError(null);
    setSaving(true);
    try {
      await busy.run(() => deleteDocuments(request.file_paths));
      goBack('/admin/requests');
    } catch {
      setError('ההחלטה נשמרה, אבל המסמכים עוד לא נמחקו. נסו למחוק שוב.');
    } finally {
      setSaving(false);
    }
  }

  async function decide(approve: boolean) {
    if (!approve && !reason.trim()) return setError('כתבו סיבה לדחייה, המשתמש יראה אותה.');
    setError(null);
    setSaving(true);
    try {
      await busy.run(() => reviewRequest(id, approve, reason.trim()), 'שומרים את ההחלטה…');
    } catch {
      setSaving(false);
      return setError('ההחלטה לא נשמרה. ייתכן שהבקשה כבר טופלה, או שזו בקשה שלכם.');
    }
    setDecided(true);
    await removeDocuments();
  }

  if (!request) {
    return (
      <View style={s.center}>{error ? <Message text={error} /> : <ActivityIndicator color={colors.primary} />}</View>
    );
  }

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={s.content}>
      <View style={s.card}>
        <Text style={s.name}>{request.profiles.full_name}</Text>
        <Text style={s.muted}>{KIND_LABEL[request.kind]}</Text>
        {request.profiles.phone ? <Text style={s.muted}>טלפון: {request.profiles.phone}</Text> : null}
        {request.address ? <Text style={s.muted}>כתובת: {request.address}</Text> : null}
      </View>

      {documents.map(({ path, url }, i) => (
        <View key={path} style={s.card}>
          {path.toLowerCase().endsWith('.pdf') ? null : (
            <Image source={{ uri: url }} style={s.document} resizeMode="contain" accessibilityLabel={`מסמך ${i + 1}`} />
          )}
          <PrimaryButton title={`פתיחת מסמך ${i + 1}`} variant="ghost" onPress={() => Linking.openURL(url)} />
        </View>
      ))}

      <Message text={error} />
      {decided ? (
        <PrimaryButton title="מחיקת המסמכים" onPress={removeDocuments} loading={saving} />
      ) : (
        <>
          <PrimaryButton title="אישור" onPress={() => decide(true)} loading={saving} />
          <Field label="סיבת דחייה" value={reason} onChangeText={setReason} placeholder="למשל: התמונה לא ברורה" maxLength={300} />
          <PrimaryButton title="דחייה" variant="outline" onPress={() => decide(false)} loading={saving} />
        </>
      )}
    </ScrollView>
  );
}

const s = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', padding: 20, backgroundColor: colors.bg },
  content: { padding: 20, gap: 14, maxWidth: 640, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, gap: 6, ...shadow },
  name: { fontSize: 20, fontWeight: '800', color: colors.text },
  muted: { fontSize: 15, color: colors.muted },
  document: { width: '100%', height: 280, borderRadius: radius.sm, backgroundColor: colors.field },
});
