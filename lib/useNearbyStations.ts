// המיקום שלי והעמדות הקרובות, משותף למסך החיפוש ולמסך המפה.
// התוצאה האחרונה נשמרת בזיכרון, כך שמעבר בין המסכים לא מאתר ולא טוען מחדש.
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

import { PublicStation, nearbyPublicStations } from '@/lib/publicStations';

export type Coords = { lat: number; lng: number };

// עד כמה רחוק מחפשים עמדות.
export const MAX_RADIUS_KM = 30;

let cache: { coords: Coords; stations: PublicStation[] } | null = null;

export function useNearbyStations() {
  const [coords, setCoords] = useState<Coords | null>(cache?.coords ?? null);
  const [stations, setStations] = useState<PublicStation[]>(cache?.stations ?? []);
  const [locating, setLocating] = useState(!cache);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const locate = useCallback(async () => {
    setError(null);
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error('אשרו גישה למיקום כדי לראות עמדות לידכם.');
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLocating(false);
    }
  }, []);

  useEffect(() => {
    if (!cache) locate();
  }, [locate]);

  useEffect(() => {
    if (!coords || cache?.coords === coords) return;
    setLoading(true);
    nearbyPublicStations(coords.lat, coords.lng, MAX_RADIUS_KM)
      .then((list) => {
        cache = { coords, stations: list };
        setStations(list);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [coords]);

  return { coords, stations, locating, loading, error, locate };
}
