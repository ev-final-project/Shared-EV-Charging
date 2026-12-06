import { Link } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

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
    <FormScreen>
      <Text style={styles.title}>Reset password</Text>
      <Text style={styles.subtitle}>We will email you a link to choose a new password</Text>
      <Field
        label="Email"
        placeholder="you@example.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        onSubmitEditing={onSubmit}
      />
      <Message text={error} />
      <Message kind="success" text={sent ? 'If this email has an account, a reset link is on its way.' : null} />
      <PrimaryButton title="Send reset link" onPress={onSubmit} loading={loading} />
      <Link href="/sign-in" style={styles.link}>
        Back to sign in
      </Link>
    </FormScreen>
  );
}
