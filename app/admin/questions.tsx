// שאלות הטופס של הבעלים (אדמין): הבעלים עונה עליהן פעם אחת לכל עמדה, והנהג מקבל את התשובות אחרי האישור.
// לכל שאלה: טקסט, סוג (תשובה בכתב או תמונה), חובה או לא, ופעילה או מושבתת.
// עמדה לא מקבלת בקשות עד שכל שאלות החובה הפעילות נענו.
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { useBusy } from '@/components/BusyOverlay';
import { Chip, Field, Message, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import { FormQuestion, addQuestion, listQuestions, updateQuestion } from '@/lib/stations/hosting';

type Draft = { text: string; kind: 'text' | 'photo'; required: boolean };
const EMPTY: Draft = { text: '', kind: 'text', required: false };

export default function QuestionsScreen() {
  const busy = useBusy();
  const [questions, setQuestions] = useState<FormQuestion[] | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    listQuestions(true)
      .then(setQuestions)
      .catch((e) => setError(e.message));
  }, []);

  useEffect(load, [load]);

  async function run(fn: () => Promise<void>) {
    setError(null);
    setSaving(true);
    try {
      await busy.run(fn);
      load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  function save() {
    if (draft.text.trim().length < 2) return setError('כתבו את השאלה.');
    run(async () => {
      if (editing) await updateQuestion(editing, { ...draft, text: draft.text.trim() });
      else await addQuestion({ ...draft, text: draft.text.trim(), sort: (questions?.length ?? 0) + 1 });
      setDraft(EMPTY);
      setEditing(null);
    });
  }

  if (!questions) {
    return <View style={[s.screen, { justifyContent: 'center', padding: 20 }]}>{error ? <Message text={error} /> : <ActivityIndicator color={colors.primary} />}</View>;
  }

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled">
      <Text style={s.muted}>
        הבעלים עונה על השאלות פעם אחת לכל עמדה. הנהג מקבל את התשובות יחד עם חלון ההגעה, אחרי שהבעלים אישר אותו.
      </Text>

      {questions.map((q) => (
        <View key={q.id} style={[s.card, !q.active && { opacity: 0.6 }]}>
          <Text style={s.qText}>{q.text}</Text>
          <Text style={s.muted}>
            {q.kind === 'photo' ? 'תמונה' : 'תשובה בכתב'} · {q.required ? 'חובה' : 'לא חובה'} · {q.active ? 'פעילה' : 'מושבתת'}
          </Text>
          <View style={{ flexDirection: 'row', gap: 16 }}>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                setEditing(q.id);
                setDraft({ text: q.text, kind: q.kind, required: q.required });
              }}>
              <Text style={s.link}>עריכה</Text>
            </Pressable>
            <Pressable accessibilityRole="button" onPress={() => run(() => updateQuestion(q.id, { active: !q.active }))}>
              <Text style={[s.link, q.active && { color: colors.error }]}>{q.active ? 'השבתה' : 'הפעלה מחדש'}</Text>
            </Pressable>
          </View>
        </View>
      ))}

      <View style={s.card}>
        <Text style={s.title}>{editing ? 'עריכת שאלה' : 'שאלה חדשה'}</Text>
        <Field label="השאלה" value={draft.text} onChangeText={(text) => setDraft((d) => ({ ...d, text }))} maxLength={300} placeholder="למשל: איפה לחנות?" />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Chip label="תשובה בכתב" active={draft.kind === 'text'} onPress={() => setDraft((d) => ({ ...d, kind: 'text' }))} />
          <Chip label="צירוף תמונה" active={draft.kind === 'photo'} onPress={() => setDraft((d) => ({ ...d, kind: 'photo' }))} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Switch
            value={draft.required}
            onValueChange={(required) => setDraft((d) => ({ ...d, required }))}
            accessibilityLabel="חובה למלא"
            trackColor={{ true: colors.primary }}
          />
          <Text style={s.qText}>חובה למלא</Text>
        </View>
        <Message text={error} />
        <PrimaryButton title={editing ? 'שמירת השינוי' : 'הוספת השאלה'} onPress={save} loading={saving} />
        {editing ? (
          <PrimaryButton
            title="ביטול העריכה"
            variant="outline"
            onPress={() => {
              setEditing(null);
              setDraft(EMPTY);
            }}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 12, maxWidth: 560, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, gap: 8, ...shadow },
  title: { fontSize: 17, fontWeight: '800', color: colors.text },
  qText: { fontSize: 16, fontWeight: '700', color: colors.text },
  muted: { fontSize: 13, color: colors.muted, lineHeight: 19 },
  link: { fontSize: 14, fontWeight: '700', color: colors.primaryDark, paddingVertical: 6 },
});
