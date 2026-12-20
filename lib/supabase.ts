import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';
import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  throw new Error(
    'Missing EXPO_PUBLIC_SUPABASE_URL or EXPO_PUBLIC_SUPABASE_ANON_KEY. Copy .env.example to .env and fill in the values.',
  );
}

// Single shared client. Uses the anon key only; never put a privileged (secret) key in the app.
export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    // Web: read the session from password-reset links; native has no URL session.
    detectSessionInUrl: Platform.OS === 'web',
  },
});

// המשתמש המחובר מתוך הסשן שנשמר במכשיר, בלי בקשה לשרת (getUser() פונה לשרת בכל קריאה).
// מתאים לדעת "מי אני" במסכים; ההרשאות עצמן נבדקות במסד בכל שאילתה.
export async function currentUser() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user ?? null;
}
