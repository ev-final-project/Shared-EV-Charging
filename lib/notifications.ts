// עדכונים בתוך האפליקציה (US-73, US-79). נוצרים רק בטריגרים במסד הנתונים.
import { supabase } from '@/lib/supabase';

export type NotifyLevel = 'all' | 'important' | 'off';

export type AppNotification = {
  id: string;
  type: string;
  important: boolean;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

const COLUMNS = 'id, type, important, title, body, link, read_at, created_at';

export async function listNotifications(limit = 50): Promise<AppNotification[]> {
  const { data, error } = await supabase
    .from('notifications')
    .select(COLUMNS)
    .order('created_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data;
}

export async function countUnread(): Promise<number> {
  const { count, error } = await supabase
    .from('notifications')
    .select('id', { count: 'exact', head: true })
    .is('read_at', null);
  if (error) throw error;
  return count ?? 0;
}

export async function markRead(id: string): Promise<void> {
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).eq('id', id).is('read_at', null);
  if (error) throw error;
}

export async function markAllRead(): Promise<void> {
  const { error } = await supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
  if (error) throw error;
}

// האם עדכון חדש קופץ כפופ-אפ, לפי הרמה שהמשתמש בחר.
export function shouldPopup(n: AppNotification, level: NotifyLevel): boolean {
  return level === 'all' || (level === 'important' && n.important);
}

// מאזין לעדכונים חדשים של המשתמש בזמן אמת. מחזיר פונקציה שמפסיקה להאזין.
export function subscribeToNotifications(userId: string, onNew: (n: AppNotification) => void): () => void {
  const channel = supabase
    .channel(`notifications:${userId}`)
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` },
      (payload) => onNew(payload.new as AppNotification),
    )
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
