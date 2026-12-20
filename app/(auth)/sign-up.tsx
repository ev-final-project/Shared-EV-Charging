import { Link } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { AuthSwitch } from '@/components/AuthSwitch';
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
      (name ? null : 'הזינו שם מלא.') ??
      validateEmail(cleanEmail) ??
      validatePassword(password) ??
      (password === confirm ? null : 'הסיסמאות לא תואמות.');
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
    <FormScreen title="יצירת חשבון" subtitle="חשבון אחד לנהיגה ולאירוח">
      <AuthSwitch active="sign-up" />
      <Field label="שם מלא" placeholder="ישראל ישראלי" autoComplete="name" value={fullName} onChangeText={setFullName} />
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
        placeholder={`לפחות ${MIN_PASSWORD} תווים`}
        secureTextEntry
        autoComplete="new-password"
        value={password}
        onChangeText={setPassword}
      />
      <Field
        label="אימות סיסמה"
        placeholder="הקלידו שוב את הסיסמה"
        secureTextEntry
        autoComplete="new-password"
        value={confirm}
        onChangeText={setConfirm}
        onSubmitEditing={onSubmit}
      />
      <Message text={error} />
      <PrimaryButton title="הרשמה" onPress={onSubmit} loading={loading} />
      <Link href="/sign-in" replace style={styles.link}>
        יש לכם חשבון? התחברו
      </Link>
    </FormScreen>
  );
}
