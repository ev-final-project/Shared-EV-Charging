// בקשות טעינה בעמדה פרטית (US-103 עד US-110): העמדות על המפה, הבקשה, התור ומעברי הסטטוס.
// כל מעבר עובר בפונקציה במסד הנתונים, שבודקת מי מבקש. ההודעות לצד השני נוצרות שם.
import { RealtimeChannel } from '@supabase/supabase-js';

import { supabase } from '@/lib/supabase';

// עמדה פרטית על המפה: מיקום מקורב בלבד (US-28).
export type PrivateStation = {
  id: string;
  name: string;
  area: string;
  connector_type: string;
  power_kw: number;
  price_per_hour: number;
  lat: number;
  lng: number;
  distance_km: number;
  is_open: boolean;
  is_busy: boolean;
  accepts_requests: boolean; // הטופס של הבעלים מלא
  mine: boolean;
};

// אפשר לבקש עכשיו: פתוחה, הטופס מלא, ולא שלי. גם כשתפוסה: נכנסים לתור, ורק האישור מחכה.
export const canRequest = (s: PrivateStation) => s.is_open && s.accepts_requests && !s.mine;

// למה אי אפשר לבקש עכשיו (לתצוגה), או null.
export function lockReason(s: PrivateStation): string | null {
  if (s.mine) return 'העמדה שלך';
  if (!s.is_open) return 'סגורה עכשיו';
  if (!s.accepts_requests) return 'הבעלים עוד לא השלים את פרטי העמדה';
  return null;
}

export async function nearbyPrivateStations(lat: number, lng: number, radiusKm: number): Promise<PrivateStation[]> {
  const { data, error } = await supabase.rpc('nearby_private_stations', { p_lat: lat, p_lng: lng, radius_km: radiusKm });
  if (error) throw error;
  return (data ?? []).map((s: PrivateStation) => ({ ...s, power_kw: Number(s.power_kw), price_per_hour: Number(s.price_per_hour) }));
}

// ---------- בקשות ----------
export type RequestStatus =
  | 'waiting'
  | 'approved'
  | 'confirmed'
  | 'on_the_way'
  | 'charging'
  | 'done'
  | 'rejected'
  | 'cancelled'
  | 'expired'
  | 'no_show';

export const ACTIVE_STATUSES: RequestStatus[] = ['waiting', 'approved', 'confirmed', 'on_the_way', 'charging'];

export const STATUS_LABEL: Record<RequestStatus, string> = {
  waiting: 'בתור',
  approved: 'אושרה, מחכה לאישור שלך',
  confirmed: 'מוכנה ליציאה',
  on_the_way: 'בדרך לעמדה',
  charging: 'הנהג/ת בעמדה, בטעינה',
  done: 'הסתיימה',
  rejected: 'לא אושרה',
  cancelled: 'בוטלה',
  expired: 'פגה',
  no_show: 'לא הגיע/ה',
};

export type ChargeRequest = {
  id: string;
  station_id: string;
  driver_id: string;
  minutes_requested: number;
  eta_minutes: number;
  distance_km: number;
  status: RequestStatus;
  window_start: string | null;
  window_end: string | null;
  trip_eta_minutes: number | null;
  created_at: string;
  station: { name: string; area: string; price_per_hour: number; approx_lat: number | null; approx_lng: number | null } | null;
};

const REQUEST_COLUMNS =
  'id, station_id, driver_id, minutes_requested, eta_minutes, distance_km, status, window_start, window_end, trip_eta_minutes, created_at, station:stations(name, area, price_per_hour, approx_lat, approx_lng)';

export async function requestCharge(stationId: string, minutes: number, etaMinutes: number, distanceKm: number): Promise<string> {
  const { data, error } = await supabase.rpc('request_charge', {
    p_station: stationId,
    p_minutes: minutes,
    p_eta: etaMinutes,
    p_distance: Math.round(distanceKm * 100) / 100,
  });
  if (error) throw new Error(error.message);
  return data as string;
}

export async function myActiveRequest(): Promise<ChargeRequest | null> {
  const { data, error } = await supabase
    .from('charge_requests')
    .select(REQUEST_COLUMNS)
    .in('status', ACTIVE_STATUSES)
    .maybeSingle();
  if (error) throw error;
  return data as unknown as ChargeRequest | null;
}

export async function getRequest(id: string): Promise<ChargeRequest> {
  const { data, error } = await supabase.from('charge_requests').select(REQUEST_COLUMNS).eq('id', id).single();
  if (error) throw error;
  return data as unknown as ChargeRequest;
}

export async function myQueuePosition(id: string): Promise<number | null> {
  const { data, error } = await supabase.rpc('my_queue_position', { p_request: id });
  if (error) throw error;
  return data as number | null;
}

// הכתובת המדויקת: מותרת רק אחרי שהבעלים אישר.
export async function exactLocation(stationId: string): Promise<{ address: string; lat: number; lng: number } | null> {
  const { data, error } = await supabase.from('station_locations').select('address, lat, lng').eq('station_id', stationId).maybeSingle();
  if (error) throw error;
  return data;
}

// ---------- התור (לבעלים) ----------
export type QueueEntry = {
  id: string;
  driver_name: string;
  minutes_requested: number;
  eta_minutes: number;
  distance_km: number;
  status: RequestStatus;
  window_start: string | null;
  window_end: string | null;
  trip_eta_minutes: number | null;
  trip_started_at: string | null;
  created_at: string;
  score: number | null;
  queue_position: number | null;
};

export async function stationQueue(stationId: string): Promise<QueueEntry[]> {
  const { data, error } = await supabase.rpc('station_queue', { p_station: stationId });
  if (error) throw new Error(error.message);
  return (data ?? []).map((e: QueueEntry) => ({
    ...e,
    distance_km: Number(e.distance_km),
    // בשרת הציון הוא עלות (נמוך = ראשון בתור). מציגים עדיפות: 100 פחות העלות, כך שגבוה = עדיף.
    score: e.score === null ? null : Math.round((100 - Number(e.score)) * 10) / 10,
  }));
}

// ---------- מעברי סטטוס ----------
async function call(fn: string, args: Record<string, unknown>) {
  const { error } = await supabase.rpc(fn, args);
  if (error) throw new Error(error.message);
}

export const approveRequest = (id: string, start: Date, end: Date) =>
  call('approve_request', { p_id: id, p_window_start: start.toISOString(), p_window_end: end.toISOString() });
export const rejectRequest = (id: string) => call('reject_request', { p_id: id });
export const confirmRequest = (id: string) => call('confirm_request', { p_id: id });
export const startTrip = (id: string, etaMinutes: number) => call('start_trip', { p_id: id, p_eta: etaMinutes });
export const markCharging = (id: string) => call('mark_charging', { p_id: id });
export const finishCharging = (id: string) => call('finish_charging', { p_id: id });
export const cancelRequest = (id: string) => call('cancel_request', { p_id: id });
export const markNoShow = (id: string) => call('mark_no_show', { p_id: id });
// זמן ההגעה העדכני של הנהג, כדי שהציון בתור לא יתיישן (בקשה ממתינה, מאושרת או מאושרת סופית).
export const updateRequestEta = (id: string, etaMinutes: number, distanceKm: number) =>
  call('update_request_eta', { p_id: id, p_eta: etaMinutes, p_distance: distanceKm });

// כל שינוי בבקשות שאני רואה (שלי, או לעמדות שלי). Realtime מכבד את ה-RLS.
export function subscribeToRequests(onChange: () => void): () => void {
  const channel: RealtimeChannel = supabase
    .channel(`charge-requests-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'charge_requests' }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}

// "13:45"
export const timeText = (iso: string) => new Date(iso).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
