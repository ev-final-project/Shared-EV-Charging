// Charging history for drivers and owners: the list and the full details of one charge.
// Everything comes from two database functions that check who is asking (charge_history migration).
import { supabase } from '@/lib/supabase';

import { RequestStatus } from './requests';

export type HistoryItem = {
  id: string;
  status: RequestStatus;
  created_at: string;
  station_name: string;
  other_name: string | null; // driver: the owner's first name. owner: the driver's full name
  minutes_requested: number;
  window_start: string | null;
  window_end: string | null;
  charging_at: string | null;
  finished_at: string | null;
};

export async function chargeHistory(asHost: boolean): Promise<HistoryItem[]> {
  const { data, error } = await supabase.rpc('my_charge_history', { p_as_host: asHost });
  if (error) throw new Error('לא הצלחנו לטעון את ההיסטוריה. נסו שוב.');
  return (data ?? []) as HistoryItem[];
}

export type ChargeDetails = {
  id: string;
  role: 'driver' | 'host' | 'admin';
  status: RequestStatus;
  minutes_requested: number;
  eta_minutes: number;
  distance_km: number;
  window_start: string | null;
  window_end: string | null;
  created_at: string;
  approved_at: string | null;
  confirmed_at: string | null;
  trip_started_at: string | null;
  trip_eta_minutes: number | null;
  charging_at: string | null;
  finished_at: string | null;
  ended_at: string | null;
  station: { id: string; name: string; area: string; connector_type: string; power_kw: number; price_per_hour: number };
  address: string | null; // only once the driver set out
  lat: number | null;
  lng: number | null;
  other_role: 'driver' | 'host';
  other_name: string | null;
  other_phone: string | null; // only once the driver set out
  answers: { question: string; answer: string | null; photo: boolean }[];
  messages: number;
};

export async function chargeDetails(id: string): Promise<ChargeDetails> {
  const { data, error } = await supabase.rpc('charge_details', { p_id: id });
  if (error) throw new Error('לא הצלחנו לטעון את פרטי הטעינה. נסו שוב.');
  return data as ChargeDetails;
}

// Minutes actually charged, from arrival to finish. null if it didn't happen (or is still going).
export function chargedMinutes(d: Pick<ChargeDetails, 'charging_at' | 'finished_at'>): number | null {
  if (!d.charging_at || !d.finished_at) return null;
  return Math.max(0, Math.round((Date.parse(d.finished_at) - Date.parse(d.charging_at)) / 60000));
}

// Estimated cost by the hourly price and the minutes charged.
export const estimatedCost = (minutes: number, pricePerHour: number) => Math.round((minutes / 60) * pricePerHour * 10) / 10;
