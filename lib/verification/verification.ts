// מצב האימות והאירוח של המשתמש המחובר: זהות מאומתת, מארח מאושר, והבקשה האחרונה מכל סוג (US-96 עד US-99).
import { getMyProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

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
  return {
    identityVerified: profile.identity_verified,
    isHost: profile.is_host,
    identityRequest: requests.find((r) => r.kind === 'identity') ?? null,
    hostRequest: requests.find((r) => r.kind === 'host') ?? null,
  };
}
