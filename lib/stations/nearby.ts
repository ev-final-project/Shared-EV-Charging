// עמדות ביתיות וציבוריות ברשימה אחת, והמסננים שלה (US-19, US-21, US-117). משותף למסך החיפוש ולמפה.
import { useSyncExternalStore } from 'react';

import { PublicStation, nearbyPublicStations } from '@/lib/publicStations';
import type { Connector } from '@/lib/stations/stations';
import { supabase } from '@/lib/supabase';

export type HostStation = {
  id: string;
  name: string;
  area: string;
  connector_type: Connector;
  power_kw: number;
  price_per_hour: number;
  lat: number; // מעוגל: הכתובת המדויקת נחשפת רק אחרי אישור
  lng: number;
  distance_km: number;
  state: 'free' | 'busy' | 'closed';
  next_free_at: string | null;
};

export type PublicItem = Omit<PublicStation, 'id'> & { kind: 'public'; id: string };
export type HostItem = HostStation & { kind: 'private' };
export type Station = PublicItem | HostItem;

// המיקום של עמדות ביתיות מעוגל, ולכן כמה עמדות באותה שכונה נופלות על אותה נקודה. מפזרים אותן בכ-150 מ' כדי שכל סמן יהיה לחיץ.
function spread(stations: HostStation[]): HostStation[] {
  const seen = new Map<string, number>();
  return stations.map((s) => {
    const key = `${s.lat},${s.lng}`;
    const n = seen.get(key) ?? 0;
    seen.set(key, n + 1);
    if (!n) return s;
    return { ...s, lat: s.lat + 0.0014 * Math.cos(n * 1.05), lng: s.lng + 0.0016 * Math.sin(n * 1.05) };
  });
}

// אם רק אחד המקורות נכשל, מציגים את השני ואומרים מה חסר.
export async function nearbyStations(lat: number, lng: number, radiusKm: number): Promise<{ stations: Station[]; warning: string | null }> {
  const [pub, host] = await Promise.allSettled([
    nearbyPublicStations(lat, lng, radiusKm),
    supabase.rpc('nearby_host_stations', { p_lat: lat, p_lng: lng, radius_km: radiusKm }).then(({ data, error }) => {
      if (error) throw error;
      return data as HostStation[];
    }),
  ]);
  if (pub.status === 'rejected' && host.status === 'rejected') throw new Error('לא הצלחנו לטעון עמדות. בדקו את החיבור ונסו שוב.');
  const stations: Station[] = [
    ...(pub.status === 'fulfilled' ? pub.value.map((s): Station => ({ ...s, kind: 'public', id: String(s.id) })) : []),
    ...(host.status === 'fulfilled' ? spread(host.value).map((s): Station => ({ ...s, kind: 'private' })) : []),
  ].sort((a, b) => a.distance_km - b.distance_km);
  const warning =
    host.status === 'rejected' ? 'העמדות הביתיות לא נטענו. מוצגות רק ציבוריות.' : pub.status === 'rejected' ? 'העמדות הציבוריות לא נטענו. מוצגות רק ביתיות.' : null;
  return { stations, warning };
}

// ---- מסננים ----
export type Filters = { kind: 'all' | 'private' | 'public'; freeNow: boolean; fast: boolean; maxKm: number };

export const NO_FILTERS: Filters = { kind: 'all', freeNow: false, fast: false, maxKm: 30 };
export const FAST_KW = 50; // מהספק הזה עמדה ביתית נחשבת מהירה

// לעמדות ציבוריות אין נתוני זמינות, ולכן "פנויות עכשיו" מציג רק ביתיות.
export function applyFilters(stations: Station[], f: Filters): Station[] {
  return stations.filter(
    (s) =>
      s.distance_km <= f.maxKm &&
      (f.kind === 'all' || s.kind === f.kind) &&
      (!f.freeNow || (s.kind === 'private' && s.state === 'free')) &&
      (!f.fast || (s.kind === 'public' ? s.fast_points > 0 : s.power_kw >= FAST_KW)),
  );
}

// ערך אחד לכל האפליקציה, כדי שהרשימה והמפה במסך מלא יציגו אותו דבר.
let filters = NO_FILTERS;
const listeners = new Set<() => void>();

export function setFilters(changes: Partial<Filters>) {
  filters = { ...filters, ...changes };
  listeners.forEach((fn) => fn());
}

const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
};

export const useFilters = () => useSyncExternalStore(subscribe, () => filters, () => filters);
