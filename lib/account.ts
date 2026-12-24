// מחיקת החשבון שלי (US-119): קודם הקבצים שלי באחסון, אחר כך המשתמש עצמו, ואז התנתקות.
import { currentUser, supabase } from '@/lib/supabase';

// בכל באקט הקבצים שלי נמצאים בתיקייה <user id>/...
const BUCKETS = ['avatars', 'station-photos', 'station-form', 'verification-docs'];

const LAST_ADMIN = 'אתם האדמין היחיד. מנו אדמין נוסף לפני מחיקת החשבון.';

// כל הקבצים בתיקייה, כולל תתי-תיקיות (תמונות עמדה נשמרות ב-<user>/<station>/...).
export async function listFiles(bucket: string, folder: string): Promise<string[]> {
  const { data, error } = await supabase.storage.from(bucket).list(folder, { limit: 1000 });
  if (error) throw error;
  const paths: string[] = [];
  for (const item of data) {
    const path = `${folder}/${item.name}`;
    if (item.id) paths.push(path);
    else paths.push(...(await listFiles(bucket, path))); // תיקייה
  }
  return paths;
}

async function deleteMyFiles(userId: string) {
  for (const bucket of BUCKETS) {
    const paths = await listFiles(bucket, userId);
    if (paths.length) {
      const { error } = await supabase.storage.from(bucket).remove(paths);
      if (error) throw error;
    }
  }
}

export async function deleteMyAccount(): Promise<void> {
  const user = await currentUser();
  if (!user) throw new Error('לא מחוברים.');

  // אותה בדיקה כמו במסד, לפני שמוחקים קבצים: האדמין האחרון לא נמחק. אדמין רואה את כל הפרופילים.
  const { data: admins } = await supabase.from('profiles').select('id').eq('role', 'admin');
  if (admins?.length === 1 && admins[0].id === user.id) throw new Error(LAST_ADMIN);

  // קבצים קודם, כל עוד המשתמש קיים. אם זה נכשל, לא מוחקים את החשבון ומבקשים לנסות שוב.
  await deleteMyFiles(user.id);

  const { error } = await supabase.rpc('delete_my_account');
  if (error) {
    if (error.message.includes('last admin')) throw new Error(LAST_ADMIN);
    throw new Error('החשבון לא נמחק. נסו שוב.');
  }
  await supabase.auth.signOut();
}
