// הגדרות עדכונים מתוך הפרופיל: מה קופץ בתוך האפליקציה, הודעות בטלפון (push), ועמדות פנויות לידי.
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { NotifyLevelPicker } from '@/components/NotifyLevelPicker';
import { Message, colors, radius, shadow } from '@/components/ui';
import { PushState, disablePush, enablePush, getNotifyNearby, getNotifyNewNearby, getPushState, setNotifyNearby, setNotifyNewNearby } from '@/lib/push';

const PUSH_NOTE: Partial<Record<PushState, string>> = {
  unsupported: 'הדפדפן או המכשיר הזה לא תומכים בהודעות.',
  'needs-install': 'באייפון, הודעות עובדות רק כשהאפליקציה מותקנת: בספארי לוחצים על "שיתוף" ואז "הוספה למסך הבית", ופותחים משם.',
  'not-configured': 'הודעות בטלפון עוד לא הופעלו בשרת.',
  denied: 'חסמתם הודעות לאתר הזה. אפשר לאשר מחדש בהגדרות הדפדפן.',
};

export default function NotificationSettingsScreen() {
  const [push, setPush] = useState<PushState | null>(null);
  const [nearby, setNearby] = useState<boolean | null>(null);
  const [newNearby, setNewNearby] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getPushState().then(setPush).catch(() => setPush('unsupported'));
    getNotifyNearby().then(setNearby);
    getNotifyNewNearby().then(setNewNearby);
  }, []);

  async function togglePush(on: boolean) {
    setError(null);
    setBusy(true);
    try {
      if (on) await enablePush();
      else await disablePush();
      setPush(await getPushState());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleNearby(on: boolean) {
    setError(null);
    setNearby(on);
    try {
      await setNotifyNearby(on);
    } catch (e) {
      setNearby(!on);
      setError((e as Error).message);
    }
  }

  async function toggleNewNearby(on: boolean) {
    setError(null);
    setNewNearby(on);
    try {
      await setNotifyNewNearby(on);
    } catch (e) {
      setNewNearby(!on);
      setError((e as Error).message);
    }
  }

  const canPush = push === 'on' || push === 'off';
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={s.content}>
      <Text style={s.section}>הודעות בטלפון</Text>
      <View style={[s.group, s.row]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.rowTitle}>הודעות גם כשהאפליקציה סגורה</Text>
          <Text style={s.rowText}>בקשה חדשה, אישור, נהג בדרך אליך, ועוד, לפי הרמה שבחרתם למטה.</Text>
        </View>
        {push === null || busy ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <Switch value={push === 'on'} disabled={!canPush} onValueChange={togglePush} accessibilityLabel="הודעות בטלפון" trackColor={{ true: colors.primary }} />
        )}
      </View>
      {push && PUSH_NOTE[push] ? <Text style={s.note}>{PUSH_NOTE[push]}</Text> : null}

      <View style={[s.group, s.row]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.rowTitle}>עמדות פנויות לידי</Text>
          <Text style={s.rowText}>
            עדכון כשעמדה פרטית עד 5 ק״מ ממך נפתחת או מתפנה. נשמר רק אזור מעוגל (בערך קילומטר), ולא מוצג לאף אחד.
          </Text>
        </View>
        {nearby === null ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <Switch value={nearby} onValueChange={toggleNearby} accessibilityLabel="עמדות פנויות לידי" trackColor={{ true: colors.primary }} />
        )}
      </View>
      <View style={[s.group, s.row]}>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={s.rowTitle}>עמדה ביתית חדשה ליד הבית</Text>
          <Text style={s.rowText}>עדכון כשנפתחת עמדה ביתית חדשה עד 5 ק״מ מכתובת הבית שלך. את הכתובת משנים בעריכת הפרופיל.</Text>
        </View>
        {newNearby === null ? (
          <ActivityIndicator color={colors.primary} />
        ) : (
          <Switch value={newNearby} onValueChange={toggleNewNearby} accessibilityLabel="עמדה ביתית חדשה ליד הבית" trackColor={{ true: colors.primary }} />
        )}
      </View>
      <Message text={error} />

      <Text style={s.section}>מה יקפוץ לך בראש המסך כשמגיע עדכון חדש?</Text>
      <View style={s.group}>
        <NotifyLevelPicker />
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  content: { padding: 20, gap: 12, maxWidth: 480, width: '100%', alignSelf: 'center' },
  section: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 4 },
  group: { backgroundColor: colors.card, borderRadius: radius.lg, overflow: 'hidden', ...shadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  rowText: { fontSize: 13, color: colors.muted, lineHeight: 19 },
  note: { fontSize: 13, color: colors.muted, lineHeight: 19, paddingHorizontal: 4 },
});
