import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD = 6;

export function validateEmail(email: string): string | null {
  if (!email) return 'הזינו אימייל.';
  return EMAIL_RE.test(email) ? null : 'הזינו כתובת אימייל תקינה.';
}

export function validatePassword(password: string): string | null {
  return password.length >= MIN_PASSWORD ? null : `הסיסמה חייבת להכיל לפחות ${MIN_PASSWORD} תווים.`;
}

// Turn Supabase auth errors into short, friendly text.
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'אימייל או סיסמה שגויים.';
  if (m.includes('already registered')) return 'לאימייל הזה כבר יש חשבון. נסו להתחבר.';
  if (m.includes('rate limit') || m.includes('too many')) return 'יותר מדי ניסיונות. המתינו דקה ונסו שוב.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'אין חיבור לשרת. בדקו את האינטרנט.';
  return message;
}

export async function sendPasswordReset(email: string) {
  // On web the reset link opens the new-password screen; native deep links come later.
  const redirectTo = Platform.OS === 'web' ? `${window.location.origin}/profile/new-password` : undefined;
  return supabase.auth.resetPasswordForEmail(email, { redirectTo });
}
