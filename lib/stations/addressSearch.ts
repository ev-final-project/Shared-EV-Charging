// חיפוש כתובת בזמן ההקלדה בטופס העמדה (US-46).
// השירות: Google Places API (New), ב-REST, כמו lib/maps/route.ts.
// הכתובת חייבת להיבחר מההצעות של Google, והמיקום שלה הוא מיקום העמדה (הבעלים יכול רק לכוונן מעט).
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

// הכתובת שנבחרה מההצעות: המיקום שלה לפי Google, הכתובת המלאה, והעיר או השכונה (לשדה הגלוי לכולם).
export type PlaceDetails = LatLng & { placeId: string; address: string; area: string };

export async function locateAddress(placeId: string, session: string): Promise<PlaceDetails> {
  const response = await fetch(`${PLACES}/places/${encodeURIComponent(placeId)}?sessionToken=${session}&languageCode=he`, {
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: { 'X-Goog-Api-Key': GOOGLE_MAPS_KEY, 'X-Goog-FieldMask': 'location,formattedAddress,addressComponents' },
  });
  if (!response.ok) throw new Error(`Places ${response.status}`);
  const place = (await response.json()) as {
    location: { latitude: number; longitude: number };
    formattedAddress?: string;
    addressComponents?: { longText: string; types: string[] }[];
  };
  const part = (type: string) => place.addressComponents?.find((c) => c.types.includes(type))?.longText;
  const city = part('locality') ?? part('administrative_area_level_2') ?? '';
  const hood = part('neighborhood') ?? part('sublocality');
  return {
    placeId,
    lat: place.location.latitude,
    lng: place.location.longitude,
    address: (place.formattedAddress ?? '').replace(/, ישראל$/, ''),
    area: hood && city ? `${hood}, ${city}` : city,
  };
}
