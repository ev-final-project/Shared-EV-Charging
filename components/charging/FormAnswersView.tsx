// הטופס של הבעלים לעמדה: השאלות שהאדמין קבע והתשובות (טקסט ותמונות). הנהג רואה אותו אחרי אישור.
import { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Text, View } from 'react-native';

import { colors, radius } from '@/components/ui';
import { FormAnswer, FormQuestion, formPhotoUrl, getAnswers, listQuestions } from '@/lib/stations/hosting';

export function FormAnswersView({ stationId }: { stationId: string }) {
  const [rows, setRows] = useState<{ q: FormQuestion; a: FormAnswer | undefined; url: string | null }[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.all([listQuestions(), getAnswers(stationId)])
      .then(async ([questions, answers]) => {
        const list = await Promise.all(
          questions.map(async (q) => {
            const a = answers.find((x) => x.question_id === q.id);
            return { q, a, url: a?.photo_path ? await formPhotoUrl(a.photo_path) : null };
          }),
        );
        if (!cancelled) setRows(list.filter((r) => r.a));
      })
      .catch(() => !cancelled && setFailed(true));
    return () => {
      cancelled = true;
    };
  }, [stationId]);

  if (failed) return <Text style={{ color: colors.error }}>לא הצלחנו לטעון את פרטי העמדה.</Text>;
  if (!rows) return <ActivityIndicator color={colors.primary} />;
  if (!rows.length) return <Text style={{ color: colors.muted }}>הבעלים לא מילא פרטים נוספים.</Text>;
  return (
    <View style={{ gap: 12 }}>
      {rows.map(({ q, a, url }) => (
        <View key={q.id} style={{ gap: 4 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.muted }}>{q.text}</Text>
          {a?.answer_text ? <Text style={{ fontSize: 16, color: colors.text, lineHeight: 22 }}>{a.answer_text}</Text> : null}
          {url ? (
            <Image
              source={{ uri: url }}
              style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.md, backgroundColor: colors.field }}
              accessibilityLabel={q.text}
              resizeMode="cover"
            />
          ) : null}
        </View>
      ))}
    </View>
  );
}
