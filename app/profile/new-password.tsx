import { useState } from 'react';
import { Text } from 'react-native';

import { useBusy } from '@/components/BusyOverlay';
import { goBack } from '@/components/nav';
import { Field, FormScreen, Message, PrimaryButton, styles } from '@/components/ui';
import { MIN_PASSWORD, friendlyAuthError, validatePassword } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

// Reached from the reset-password email link (signed in by the link) or from My profile.
export default function NewPasswordScreen() {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);
  const busy = useBusy();

  async function onSubmit() {
    const invalid = validatePassword(password) ?? (password === confirm ? null : 'הסיסמאות לא תואמות.');
    if (invalid) return setError(invalid);
    setLoading(true);
    setError(null);
    const { error } = await busy.run(() => supabase.auth.updateUser({ password }), 'שומרים…');
    setLoading(false);
    if (error) return setError(friendlyAuthError(error.message));
    setDone(true);
    setTimeout(() => goBack('/'), 1200);
  }

  return (
    <FormScreen>
      <Text style={styles.title}>בחירת סיסמה חדשה</Text>
      <Field
        label="סיסמה חדשה"
        placeholder={`לפחות ${MIN_PASSWORD} תווים`}
        secureTextEntry
        autoComplete="new-password"
        value={password}
        onChangeText={setPassword}
      />
      <Field
        label="אימות סיסמה"
        secureTextEntry
        autoComplete="new-password"
        value={confirm}
        onChangeText={setConfirm}
        onSubmitEditing={onSubmit}
      />
      <Message text={error} />
      <Message kind="success" text={done ? 'הסיסמה עודכנה.' : null} />
      <PrimaryButton title="עדכון סיסמה" onPress={onSubmit} loading={loading} />
    </FormScreen>
  );
}
