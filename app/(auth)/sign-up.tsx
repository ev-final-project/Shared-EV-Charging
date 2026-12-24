import { Link } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { AddressField } from '@/components/AddressField';
import { AuthSwitch } from '@/components/AuthSwitch';
import { useBusy } from '@/components/BusyOverlay';
import { TermsCheckbox } from '@/components/TermsCheckbox';
import { Field, FormScreen, Message, PrimaryButton, styles } from '@/components/ui';
import { MIN_PASSWORD, friendlyAuthError, validateEmail, validatePassword } from '@/lib/auth';
import type { Home } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

export default function SignUpScreen() {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [home, setHome] = useState<Home | null>(null);
  const [terms, setTerms] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { run } = useBusy();

  async function onSubmit() {
    const name = fullName.trim();
    const cleanEmail = email.trim().toLowerCase();
    const invalid =
      (name ? null : 'הזינו שם מלא.') ??
      validateEmail(cleanEmail) ??
      validatePassword(password) ??
      (password === confirm ? null : 'הסיסמאות לא תואמות.') ??
      (home ? null : 'בחרו את כתובת הבית מתוך ההצעות של Google.') ??
      (terms ? null : 'כדי להירשם צריך לאשר את תנאי השימוש.');
    if (invalid) return setError(invalid);
    setLoading(true);
    setError(null);
    // הכתובת והאישור נשמרים במסד יחד עם יצירת החשבון (handle_new_user).
    const { error } = await run(() =>
      supabase.auth.signUp({
        email: cleanEmail,
        password,
        options: {
          data: {
            full_name: name,
            home_address: home!.address,
            home_place_id: home!.place_id,
            home_lat: home!.lat,
            home_lng: home!.lng,
            terms_accepted: true,
          },
        },
      }),
    );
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
      />
      <AddressField label="כתובת הבית (לעדכונים על עמדות חדשות לידך)" value={home} onChange={setHome} />
      <TermsCheckbox checked={terms} onChange={setTerms} />
      <Message text={error} />
      <PrimaryButton title="הרשמה" onPress={onSubmit} loading={loading} />
      <Link href="/sign-in" replace style={styles.link}>
        יש לכם חשבון? התחברו
      </Link>
    </FormScreen>
  );
}
