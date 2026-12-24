// השלמת פרטים חד-פעמית: כתובת בית ואישור תנאי השימוש.
// מוצג למי שנרשם לפני שהשדות האלה נוספו, או אם הם לא נשמרו בהרשמה. בלי זה אי אפשר להמשיך באפליקציה.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { AddressField } from '@/components/AddressField';
import { useBusy } from '@/components/BusyOverlay';
import { TermsCheckbox } from '@/components/TermsCheckbox';
import { FormScreen, Message, PrimaryButton, styles } from '@/components/ui';
import { put } from '@/lib/cache';
import { Home, acceptTerms, setMyHome } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

export default function OnboardingScreen() {
  const { home: needsHomeParam, terms: needsTermsParam } = useLocalSearchParams<{ home?: string; terms?: string }>();
  const needsHome = needsHomeParam !== '0';
  const needsTerms = needsTermsParam !== '0';
  const [home, setHome] = useState<Home | null>(null);
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { run } = useBusy();

  async function save() {
    if (needsHome && !home) return setError('בחרו את כתובת הבית מתוך ההצעות של Google.');
    if (needsTerms && !terms) return setError('כדי להמשיך צריך לאשר את תנאי השימוש.');
    setError(null);
    setLoading(true);
    try {
      await run(async () => {
        if (needsHome) await setMyHome(home!);
        if (needsTerms) await acceptTerms();
      });
      put('onboarding', { needsHome: false, needsTerms: false });
      router.replace('/');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <FormScreen title="עוד רגע מתחילים" subtitle="פעם אחת בלבד">
      {needsHome ? (
        <>
          <Text style={styles.label}>
            מה כתובת הבית שלכם? כשתיפתח עמדה ביתית חדשה עד 5 ק״מ ממנה, נעדכן אתכם. הכתובת לא מוצגת לאף אחד.
          </Text>
          <AddressField label="כתובת הבית" value={home} onChange={setHome} />
        </>
      ) : null}
      {needsTerms ? <TermsCheckbox checked={terms} onChange={setTerms} /> : null}
      <Message text={error} />
      <PrimaryButton title="המשך" onPress={save} loading={loading} />
      <Text style={styles.link} accessibilityRole="button" onPress={() => run(() => supabase.auth.signOut(), 'מתנתקים…')}>
        התנתקות
      </Text>
    </FormScreen>
  );
}
