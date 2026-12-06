import { Link } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { Field, FormScreen, Message, PrimaryButton, styles } from '@/components/ui';
import { MIN_PASSWORD, friendlyAuthError, validateEmail, validatePassword } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export default function SignUpScreen() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit() {
    const name = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const invalid =
      (name ? null : 'Enter your full name.') ??
      validateEmail(cleanEmail) ??
      validatePassword(password) ??
      (password === confirm ? null : 'Passwords do not match.');
    if (invalid) return setError(invalid);
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.signUp({
      email: cleanEmail,
      password,
      options: { data: { full_name: name } },
    });
    if (error) setError(friendlyAuthError(error.message));
    setLoading(false);
  }

  return (
    <FormScreen>
      <Text style={styles.title}>Create account</Text>
      <Text style={styles.subtitle}>One account for driving and hosting</Text>
      <Field label="Full name" placeholder="Jane Doe" autoComplete="name" value={fullName} onChangeText={setFullName} />
      <Field
        label="Email"
        placeholder="you@example.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <Field
        label="Password"
        placeholder={`At least ${MIN_PASSWORD} characters`}
        secureTextEntry
        autoComplete="new-password"
        value={password}
        onChangeText={setPassword}
      />
      <Field
        label="Confirm password"
        placeholder="Repeat password"
        secureTextEntry
        autoComplete="new-password"
        value={confirm}
        onChangeText={setConfirm}
        onSubmitEditing={onSubmit}
      />
      <Message text={error} />
      <PrimaryButton title="Sign up" onPress={onSubmit} loading={loading} />
      <Link href="/sign-in" style={styles.link}>
        Already have an account? Sign in
      </Link>
    </FormScreen>
  );
}
