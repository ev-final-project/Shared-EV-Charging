import { useState } from 'react';
import { Text } from 'react-native';

import { BackButton, goBack } from '@/components/nav';
import { Field, FormScreen, Message, PrimaryButton, styles } from '@/components/ui';
import { friendlyAuthError, sendPasswordReset, validateEmail } from '@/lib/auth';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);

  async function onSubmit() {
    const cleanEmail = email.trim().toLowerCase();
    const invalid = validateEmail(cleanEmail);
    if (invalid) return setError(invalid);
    setLoading(true);
    setError(null);
    const { error } = await sendPasswordReset(cleanEmail);
    if (error) setError(friendlyAuthError(error.message));
    else setSent(true);
    setLoading(false);
  }

  return (
    <FormScreen
      title="איפוס סיסמה"
      subtitle="נשלח לכם קישור לבחירת סיסמה חדשה"
      corner={<BackButton fallback="/sign-in" color="#fff" />}>
      <Field
        label="אימייל"
        placeholder="you@example.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        onSubmitEditing={onSubmit}
      />
      <Message text={error} />
      <Message kind="success" text={sent ? 'אם לאימייל הזה יש חשבון, קישור לאיפוס בדרך אליכם.' : null} />
      <PrimaryButton title="שליחת קישור לאיפוס" onPress={onSubmit} loading={loading} />
      <Text accessibilityRole="link" onPress={() => goBack('/sign-in')} style={styles.link}>
        חזרה להתחברות
      </Text>
    </FormScreen>
  );
}
