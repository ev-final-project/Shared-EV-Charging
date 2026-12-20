// מצב האימות והאירוח של המשתמש המחובר: זהות מאומתת, מארח מאושר, והבקשה האחרונה מכל סוג (US-96 עד US-99).
import * as ImagePicker from 'expo-image-picker';

import { getMyProfile } from '@/lib/profile';
import { put } from '@/lib/cache';
import { currentUser, supabase } from '@/lib/supabase';

export type RequestKind = 'identity' | 'host';
export type RequestStatus = 'pending' | 'approved' | 'rejected';

export type VerificationRequest = {
  id: string;
  kind: RequestKind;
  status: RequestStatus;
  reason: string | null;
  created_at: string;
};

export type HostingStatus = {
  identityVerified: boolean;
  isHost: boolean;
  identityRequest: VerificationRequest | null;
  hostRequest: VerificationRequest | null;
};

// מה מציגים בטאב "אירוח". RLS מחזיר רק את הבקשות של המשתמש עצמו.
export async function getHostingStatus(): Promise<HostingStatus> {
  const [profile, { data, error }] = await Promise.all([
    getMyProfile(),
    supabase
      .from('verification_requests')
      .select('id, kind, status, reason, created_at')
      .order('created_at', { ascending: false }),
  ]);
  if (error) throw error;
  const requests = (data ?? []) as VerificationRequest[];
  const status = {
    identityVerified: profile.identity_verified,
    isHost: profile.is_host,
    identityRequest: requests.find((r) => r.kind === 'identity') ?? null,
    hostRequest: requests.find((r) => r.kind === 'host') ?? null,
  };
  put('hosting', status);
  return status;
}

// ---------- הגשת בקשה (US-96, US-98, US-99) ----------

const BUCKET = 'verification-docs';
export const MAX_FILES = 5; // כמו במסד הנתונים
const MAX_BYTES = 10 * 1024 * 1024; // כמו בבאקט
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export type PickedDoc = { uri: string; mimeType: string };

// בחירת תמונות של מסמכים. מחזיר את התקינות, ואם חלק נפסלו.
export async function pickDocuments(room: number): Promise<{ docs: PickedDoc[]; skipped: boolean }> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: room,
    quality: 0.8,
  });
  if (result.canceled) return { docs: [], skipped: false };
  const valid = result.assets.filter((a) => TYPES.includes(a.mimeType ?? 'image/jpeg') && (a.fileSize ?? 0) <= MAX_BYTES);
  return {
    docs: valid.slice(0, room).map((a) => ({ uri: a.uri, mimeType: a.mimeType ?? 'image/jpeg' })),
    skipped: valid.length < result.assets.length,
  };
}

// מעלה את הקבצים לתיקייה של המשתמש בבאקט הפרטי, ויוצר בקשה. המסד בודק שמותר להגיש.
export async function submitRequest(kind: RequestKind, docs: PickedDoc[], address?: string): Promise<void> {
  const user = await currentUser();
  if (!user) throw new Error('לא מחוברים.');
  const stamp = Date.now();
  const paths: string[] = [];
  for (const [i, doc] of docs.entries()) {
    const ext = doc.mimeType.split('/')[1] ?? 'jpg';
    const path = `${user.id}/${kind}-${stamp}-${i + 1}.${ext}`;
    const body = await (await fetch(doc.uri)).arrayBuffer();
    const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: doc.mimeType });
    if (error) throw new Error('העלאת הקובץ נכשלה. נסו שוב.');
    paths.push(path);
  }
  const { error } = await supabase
    .from('verification_requests')
    .insert({ kind, file_paths: paths, address: address?.trim() || null });
  if (error) throw new Error(friendlyRequestError(error.code));
}

function friendlyRequestError(code?: string): string {
  if (code === '23505') return 'כבר יש לך בקשה שממתינה לאדמין.';
  if (code === '42501') return 'אי אפשר להגיש את הבקשה הזו עכשיו. בדקו את הסטטוס בטאב "אירוח".';
  return 'שליחת הבקשה נכשלה. נסו שוב.';
}
