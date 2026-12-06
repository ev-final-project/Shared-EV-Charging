import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const MIN_PASSWORD = 6;

export function validateEmail(email: string): string | null {
  if (!email) return 'Enter your email.';
  return EMAIL_RE.test(email) ? null : 'Enter a valid email address.';
}

export function validatePassword(password: string): string | null {
  return password.length >= MIN_PASSWORD ? null : `Password must be at least ${MIN_PASSWORD} characters.`;
}

// Turn Supabase auth errors into short, friendly text.
export function friendlyAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return 'Wrong email or password.';
  if (m.includes('already registered')) return 'This email already has an account. Try signing in.';
  if (m.includes('rate limit') || m.includes('too many')) return 'Too many attempts. Wait a minute and try again.';
  if (m.includes('failed to fetch') || m.includes('network')) return 'No connection to the server. Check your internet.';
  return message;
}

export async function sendPasswordReset(email: string) {
  // On web the reset link opens the new-password screen; native deep links come later.
  const redirectTo = Platform.OS === 'web' ? `${window.location.origin}/profile/new-password` : undefined;
  return supabase.auth.resetPasswordForEmail(email, { redirectTo });
}
