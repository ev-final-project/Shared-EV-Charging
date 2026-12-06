import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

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

  async function onSubmit() {
    const invalid = validatePassword(password) ?? (password === confirm ? null : 'Passwords do not match.');
    if (invalid) return setError(invalid);
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (error) return setError(friendlyAuthError(error.message));
    setDone(true);
    setTimeout(() => router.replace('/'), 1200);
  }

  return (
    <FormScreen>
      <Text style={styles.title}>Choose a new password</Text>
      <Field
        label="New password"
        placeholder={`At least ${MIN_PASSWORD} characters`}
        secureTextEntry
        autoComplete="new-password"
        value={password}
        onChangeText={setPassword}
      />
      <Field
        label="Confirm password"
        secureTextEntry
        autoComplete="new-password"
        value={confirm}
        onChangeText={setConfirm}
        onSubmitEditing={onSubmit}
      />
      <Message text={error} />
      <Message kind="success" text={done ? 'Password updated.' : null} />
      <PrimaryButton title="Update password" onPress={onSubmit} loading={loading} />
    </FormScreen>
  );
}
