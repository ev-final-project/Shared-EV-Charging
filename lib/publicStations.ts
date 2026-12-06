import { supabase } from '@/lib/supabase';

export type PublicStation = {
  id: number;
  operator: string;
  name: string;
  address: string | null;
  total_points: number;
  fast_points: number;
  slow_points: number;
  lat: number;
  lng: number;
  distance_km: number;
};

export const RADII_KM = [5, 10, 20] as const;
export const BEER_SHEVA_CENTER = { lat: 31.2518, lng: 34.7913 };

// Government stations within radiusKm of a point, nearest first (computed in the database).
export async function nearbyPublicStations(lat: number, lng: number, radiusKm: number): Promise<PublicStation[]> {
  const { data, error } = await supabase.rpc('nearby_public_stations', { p_lat: lat, p_lng: lng, radius_km: radiusKm });
  if (error) throw error;
  return data ?? [];
}
