import { Link } from 'expo-router';
import { useState } from 'react';
import { Image, Text } from 'react-native';

import { Field, FormScreen, Message, PrimaryButton, styles } from '@/components/ui';
import { friendlyAuthError, validateEmail } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export default function SignInScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function onSubmit() {
    const cleanEmail = email.trim().toLowerCase();
    const invalid = validateEmail(cleanEmail) ?? (password ? null : 'Enter your password.');
    if (invalid) return setError(invalid);
    setLoading(true);
    setError(null);
    const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
    if (error) setError(friendlyAuthError(error.message));
    setLoading(false);
  }

  return (
    <FormScreen>
      <Image source={require('@/assets/images/icon.png')} style={logo} accessibilityLabel="Shared EV Charging logo" />
      <Text style={styles.title}>Welcome back</Text>
      <Text style={styles.subtitle}>Sign in to find or share a charger</Text>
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
        placeholder="Your password"
        secureTextEntry
        autoComplete="current-password"
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={onSubmit}
      />
      <Link href="/forgot-password" style={[styles.link, { textAlign: 'right' }]}>
        Forgot password?
      </Link>
      <Message text={error} />
      <PrimaryButton title="Sign in" onPress={onSubmit} loading={loading} />
      <Link href="/sign-up" style={styles.link}>
        No account? Sign up
      </Link>
    </FormScreen>
  );
}

const logo = { width: 72, height: 72, borderRadius: 16, alignSelf: 'center' as const };
