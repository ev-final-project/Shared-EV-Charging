// צ'אט בין הנהג לבעלים על בקשת טעינה: הודעות מוכנות (לחיצה אחת) ומעט טקסט חופשי.
// פתוח מאישור הבעלים ועד סיום הטעינה. כל הודעה מגיעה לצד השני גם כעדכון (ומשם push).
import { RealtimeChannel } from '@supabase/supabase-js';

import { ChargeRequest } from '@/lib/charging/requests';
import { supabase } from '@/lib/supabase';

export type ChatMessage = { id: string; sender_id: string; body: string; created_at: string };

// הודעות מוכנות לכל צד.
export const QUICK_REPLIES = {
  driver: ['אני בדרך', 'עוד 5 דקות אצלך', 'אני ליד השער', 'איפה בדיוק לחנות?', 'מאחר/ת בכמה דקות, סליחה', 'הכבל לא מתחבר', 'סיימתי לטעון, תודה!'],
  host: ['מגיע/ה לפתוח עכשיו', 'פתחתי, אפשר להתחבר', 'אפשר לחנות במקום המסומן', 'השער פתוח', 'עוד 2 דקות אצלך', 'הכול בסדר?', 'תודה, נסיעה טובה!'],
} as const;

export const CHAT_STATUSES = ['approved', 'confirmed', 'on_the_way', 'charging'] as const;

export async function listMessages(requestId: string): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('request_messages')
    .select('id, sender_id, body, created_at')
    .eq('request_id', requestId)
    .order('created_at');
  if (error) throw error;
  return data;
}

export async function sendMessage(requestId: string, body: string): Promise<void> {
  const text = body.trim();
  if (!text) return;
  const { error } = await supabase.from('request_messages').insert({ request_id: requestId, body: text.slice(0, 300) });
  if (error) throw new Error('ההודעה לא נשלחה. הצ׳אט פתוח רק מאישור הבעלים ועד סיום הטעינה.');
}

export function subscribeToChat(requestId: string, onMessage: () => void): () => void {
  const channel: RealtimeChannel = supabase
    .channel(`chat-${requestId}-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'request_messages', filter: `request_id=eq.${requestId}` }, onMessage)
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

// "הגעתי": הבקשה עוברת לטעינה, והבעלים מקבל הודעה בצ'אט.
export async function driverArrived(requestId: string): Promise<void> {
  const { error } = await supabase.rpc('driver_arrived', { p_id: requestId });
  if (error) throw new Error(error.message);
}

// השיחות הפעילות שלי: כנהג (הבקשה שלי) או כבעלים (בקשות לעמדות שלי).
export type ActiveChat = ChargeRequest & { party: 'driver' | 'host' };

export async function myActiveChats(): Promise<ActiveChat[]> {
  const user = (await supabase.auth.getSession()).data.session?.user;
  if (!user) return [];
  const { data, error } = await supabase
    .from('charge_requests')
    .select('id, station_id, driver_id, minutes_requested, eta_minutes, distance_km, status, window_start, window_end, trip_eta_minutes, created_at, station:stations(name, area, price_per_hour)')
    .in('status', CHAT_STATUSES as unknown as string[])
    .order('updated_at', { ascending: false });
  if (error) throw error;
  return (data as unknown as ChargeRequest[]).map((r) => ({ ...r, party: r.driver_id === user.id ? 'driver' : 'host' }));
}
