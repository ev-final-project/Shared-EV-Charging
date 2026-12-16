// גישה לנתונים של האדמין: רשימת בקשות האימות, צפייה במסמכים והחלטה (US-100, US-101).
// ההרשאה עצמה נאכפת במסד הנתונים (is_admin), לא כאן.
import { supabase } from '@/lib/supabase';

const BUCKET = 'verification-docs';

export type VerificationRequest = {
  id: string;
  kind: 'identity' | 'host';
  file_paths: string[];
  address: string | null;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
  profiles: { full_name: string; phone: string | null };
};

export const KIND_LABEL: Record<VerificationRequest['kind'], string> = {
  identity: 'אימות זהות',
  host: 'בקשה להפוך למארח',
};

// שם הקשר מפורש כי לטבלה יש שני קשרים ל-profiles: המגיש והאדמין שבדק.
const COLUMNS =
  'id, kind, file_paths, address, status, created_at, profiles!verification_requests_user_id_fkey(full_name, phone)';

export async function listPendingRequests(): Promise<VerificationRequest[]> {
  const { data, error } = await supabase
    .from('verification_requests')
    .select(COLUMNS)
    .eq('status', 'pending')
    .order('created_at')
    .returns<VerificationRequest[]>();
  if (error) throw error;
  return data;
}

export async function getRequest(id: string): Promise<VerificationRequest> {
  const { data, error } = await supabase
    .from('verification_requests')
    .select(COLUMNS)
    .eq('id', id)
    .returns<VerificationRequest[]>()
    .single();
  if (error) throw error;
  return data as VerificationRequest;
}

// קישורים זמניים למסמכים (5 דקות), כי האחסון פרטי.
export async function getDocuments(paths: string[]): Promise<{ path: string; url: string }[]> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(paths, 300);
  if (error) throw error;
  return data.flatMap((d) => (d.path && d.signedUrl ? [{ path: d.path, url: d.signedUrl }] : []));
}

export async function reviewRequest(id: string, approve: boolean, reason?: string): Promise<void> {
  const { error } = await supabase.rpc('review_request', { p_id: id, p_approve: approve, p_reason: reason ?? null });
  if (error) throw error;
}

// אחרי החלטה לא שומרים תעודות.
export async function deleteDocuments(paths: string[]): Promise<void> {
  const { error } = await supabase.storage.from(BUCKET).remove(paths);
  if (error) throw error;
}
