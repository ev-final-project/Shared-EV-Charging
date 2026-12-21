import type { NotifyLevel } from '@/lib/notifications';
import { peek, put } from '@/lib/cache';
import { currentUser, supabase } from '@/lib/supabase';

export type Profile = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  phone: string | null;
  is_host: boolean;
  identity_verified: boolean;
  role: 'user' | 'admin';
  notify_level: NotifyLevel;
};

export type ProfileUpdate = Partial<Pick<Profile, 'full_name' | 'avatar_url' | 'phone' | 'notify_level'>> & { notify_nearby?: boolean };

async function myId(): Promise<string> {
  const user = await currentUser();
  if (!user) throw new Error('לא מחוברים.');
  return user.id;
}

export async function getMyProfile(): Promise<Profile> {
  const id = await myId();
  const { data, error } = await supabase
    .from('profiles')
    .select('id, full_name, avatar_url, phone, is_host, identity_verified, role, notify_level')
    .eq('id', id)
    .single();
  if (error) throw error;
  put('profile', data);
  return data;
}

export async function updateMyProfile(changes: ProfileUpdate): Promise<void> {
  const id = await myId();
  const { error } = await supabase.from('profiles').update(changes).eq('id', id);
  if (error) throw error;
  const cached = peek<Profile>('profile');
  if (cached) put('profile', { ...cached, ...changes });
}

// Uploads a picked image to avatars/<user id>/... and saves its public URL on the profile.
export async function uploadAvatar(uri: string, mimeType = 'image/jpeg'): Promise<string> {
  const id = await myId();
  const ext = mimeType.split('/')[1] ?? 'jpg';
  const path = `${id}/avatar-${Date.now()}.${ext}`; // new name each time so caches show the new picture
  const body = await (await fetch(uri)).arrayBuffer();
  const { error } = await supabase.storage.from('avatars').upload(path, body, { contentType: mimeType });
  if (error) throw error;
  const url = supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl;
  await updateMyProfile({ avatar_url: url });
  return url;
}
