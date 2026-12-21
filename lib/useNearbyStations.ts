// המיקום שלי והעמדות הקרובות, משותף למסך החיפוש ולמסך המפה.
// התוצאה האחרונה נשמרת בזיכרון, כך שמעבר בין המסכים לא מאתר מחדש. הזמינות מתרעננת ברקע בכל כניסה.
import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';

import { Station, nearbyStations } from '@/lib/stations/nearby';

export type Coords = { lat: number; lng: number };

// עד כמה רחוק מחפשים עמדות.
export const MAX_RADIUS_KM = 30;

let cache: { coords: Coords; stations: Station[] } | null = null;

export async function locateMe(): Promise<Coords> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  if (status !== 'granted') throw new Error('אשרו גישה למיקום כדי לראות עמדות לידכם.');
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
  return { lat: pos.coords.latitude, lng: pos.coords.longitude };
}

// המיקום האחרון שכבר אותר, או איתור חדש.
export const myCoords = async () => cache?.coords ?? (await locateMe());

export function useNearbyStations() {
  const [coords, setCoords] = useState<Coords | null>(cache?.coords ?? null);
  const [stations, setStations] = useState<Station[]>(cache?.stations ?? []);
  const [locating, setLocating] = useState(!cache);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const locate = useCallback(async () => {
    setError(null);
    setLocating(true);
    try {
      setCoords(await locateMe());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLocating(false);
    }
  }, []);

  useEffect(() => {
    if (!cache) locate();
  }, [locate]);

  useFocusEffect(
    useCallback(() => {
      if (!coords) return;
      let cancelled = false;
      // מסך טעינה רק כשאין עדיין מה להציג למיקום הזה.
      setLoading(cache?.coords !== coords);
      nearbyStations(coords.lat, coords.lng, MAX_RADIUS_KM)
        .then(({ stations: list, warning }) => {
          if (cancelled) return;
          cache = { coords, stations: list };
          setStations(list);
          setError(warning);
        })
        .catch((e) => !cancelled && setError(e.message))
        .finally(() => !cancelled && setLoading(false));
      return () => {
        cancelled = true;
      };
    }, [coords]),
  );

  return { coords, stations, locating, loading, error, locate };
}
