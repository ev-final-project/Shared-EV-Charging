import { Link } from 'expo-router';
import { useState } from 'react';
import { Image, Text } from 'react-native';

import { useBusy } from '@/components/BusyOverlay';
import { AuthSwitch } from '@/components/AuthSwitch';
import { Field, FormScreen, Message, PrimaryButton, styles } from '@/components/ui';
import { friendlyAuthError, validateEmail } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

export default function SignInScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const busy = useBusy();

  async function onSubmit() {
    const cleanEmail = email.trim().toLowerCase();
    const invalid = validateEmail(cleanEmail) ?? (password ? null : 'הזינו סיסמה.');
    if (invalid) return setError(invalid);
    setLoading(true);
    setError(null);
    const { error } = await busy.run(() => supabase.auth.signInWithPassword({ email: cleanEmail, password }), 'מתחברים…');
    if (error) setError(friendlyAuthError(error.message));
    setLoading(false);
  }

  return (
    <FormScreen title="ברוכים השבים" subtitle="מצאו עמדת טעינה קרובה או שתפו את שלכם">
      <Image source={require('@/assets/images/icon.png')} style={logo} accessibilityLabel="לוגו שיתוף עמדות טעינה" />
      <AuthSwitch active="sign-in" />
      <Field
        label="אימייל"
        placeholder="you@example.com"
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
      />
      <Field
        label="סיסמה"
        placeholder="הסיסמה שלכם"
        secureTextEntry
        autoComplete="current-password"
        value={password}
        onChangeText={setPassword}
        onSubmitEditing={onSubmit}
      />
      <Link href="/forgot-password" style={[styles.link, { textAlign: 'left' }]}>
        שכחתם סיסמה?
      </Link>
      <Message text={error} />
      <PrimaryButton title="התחברות" onPress={onSubmit} loading={loading} />
      <Link href="/sign-up" replace style={styles.link}>
        אין לכם חשבון? הירשמו
      </Link>
    </FormScreen>
  );
}

const logo = { width: 64, height: 64, borderRadius: 18, marginTop: -56, borderWidth: 4, borderColor: '#fff', alignSelf: 'center' as const };
