// המיקום שלי והעמדות הקרובות: הציבוריות (משרד התחבורה) והפרטיות (מארחים).
// התוצאה האחרונה נשמרת בזיכרון, כך שחזרה למסך לא מאתרת ולא טוענת מחדש.
// הפרטיות משתנות כל הזמן (פתוחה, תפוסה), ולכן refreshPrivate מרענן רק אותן.
import * as Location from 'expo-location';
import { useCallback, useEffect, useState } from 'react';

import { PrivateStation, nearbyPrivateStations } from '@/lib/charging/requests';
import { PublicStation, nearbyPublicStations } from '@/lib/publicStations';

export type Coords = { lat: number; lng: number };

// עד כמה רחוק מחפשים עמדות.
export const MAX_RADIUS_KM = 30;

let cache: { coords: Coords; stations: PublicStation[]; privateStations: PrivateStation[] } | null = null;

// עמדות פרטיות: אם הטעינה נכשלה, ממשיכים עם הציבוריות בלבד.
const loadPrivate = (c: Coords) => nearbyPrivateStations(c.lat, c.lng, MAX_RADIUS_KM).catch(() => [] as PrivateStation[]);

export function useNearbyStations() {
  const [coords, setCoords] = useState<Coords | null>(cache?.coords ?? null);
  const [stations, setStations] = useState<PublicStation[]>(cache?.stations ?? []);
  const [privateStations, setPrivateStations] = useState<PrivateStation[]>(cache?.privateStations ?? []);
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
    Promise.all([nearbyPublicStations(coords.lat, coords.lng, MAX_RADIUS_KM), loadPrivate(coords)])
      .then(([list, privateList]) => {
        cache = { coords, stations: list, privateStations: privateList };
        setStations(list);
        setPrivateStations(privateList);
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [coords]);

  const refreshPrivate = useCallback(async () => {
    if (!coords) return;
    const list = await loadPrivate(coords);
    if (cache) cache = { ...cache, privateStations: list };
    setPrivateStations(list);
  }, [coords]);

  return { coords, stations, privateStations, locating, loading, error, locate, refreshPrivate };
}
