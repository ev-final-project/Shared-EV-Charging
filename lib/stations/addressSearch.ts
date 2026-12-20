// חיפוש כתובת בזמן ההקלדה, כדי להזיז אליה את המפה בטופס העמדה (US-46).
// השירות: Google Places API (New), ב-REST, כמו lib/maps/route.ts.
// המיקום של Google משמש רק להזזת המפה. את הנקודה שנשמרת בעל העמדה מסמן בעצמו.
import { GOOGLE_MAPS_KEY } from '@/lib/maps/google';

const PLACES = 'https://places.googleapis.com/v1';
const TIMEOUT_MS = 6000;
const NEAR_RADIUS_M = 30000;

export const MIN_QUERY = 3;

type LatLng = { lat: number; lng: number };
export type Address = { placeId: string; label: string };

// מזהה לחיפוש אחד (הקלדה ואז בחירה). Google מחייבת לפיו פעם אחת, ולא על כל אות.
export const newSearchSession = () =>
  `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;

// near: מרכז המפה. כשלא כתבו עיר, כתובות קרובות אליו מופיעות קודם.
export async function suggestAddresses(text: string, session: string, near?: LatLng): Promise<Address[]> {
  const input = text.trim();
  if (input.length < MIN_QUERY) return [];
  const response = await fetch(`${PLACES}/places:autocomplete`, {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': GOOGLE_MAPS_KEY },
    body: JSON.stringify({
      input,
      sessionToken: session,
      languageCode: 'he',
      regionCode: 'IL',
      includedRegionCodes: ['il'],
      ...(near && {
        locationBias: { circle: { center: { latitude: near.lat, longitude: near.lng }, radius: NEAR_RADIUS_M } },
      }),
    }),
  });
  if (!response.ok) throw new Error(`Places ${response.status}`);
  const { suggestions = [] } = (await response.json()) as {
    suggestions?: { placePrediction?: { placeId: string; text: { text: string } } }[];
  };
  return suggestions.flatMap(({ placePrediction: p }) => (p ? [{ placeId: p.placeId, label: p.text.text }] : []));
}

export async function locateAddress(placeId: string, session: string): Promise<LatLng> {
  const response = await fetch(`${PLACES}/places/${encodeURIComponent(placeId)}?sessionToken=${session}`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'X-Goog-Api-Key': GOOGLE_MAPS_KEY, 'X-Goog-FieldMask': 'location' },
  });
  if (!response.ok) throw new Error(`Places ${response.status}`);
  const { location } = (await response.json()) as { location: { latitude: number; longitude: number } };
  return { lat: location.latitude, lng: location.longitude };
}
