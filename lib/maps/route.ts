// מסלול נסיעה מהנהג לעמדה, דרך Google Routes API (REST).
// בכוונה REST ולא ספריית ה-JS של המפה: אותו קוד יעבוד גם באפליקציית iOS בהמשך.
// לפי תנאי Google, את המסלול מציגים רק על מפת Google.
import { GOOGLE_MAPS_KEY } from './google';

export type LatLng = { lat: number; lng: number };

export type Route = {
  path: LatLng[]; // הנקודות לאורך הכביש, מהנהג אל העמדה
  distanceKm: number;
  minutes: number;
};

const ENDPOINT = 'https://routes.googleapis.com/directions/v2:computeRoutes';

export async function computeRoute(from: LatLng, to: LatLng, signal?: AbortSignal): Promise<Route> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    signal,
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': GOOGLE_MAPS_KEY,
      'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
    },
    body: JSON.stringify({
      origin: { location: { latLng: { latitude: from.lat, longitude: from.lng } } },
      destination: { location: { latLng: { latitude: to.lat, longitude: to.lng } } },
      travelMode: 'DRIVE',
      routingPreference: 'TRAFFIC_AWARE',
      languageCode: 'he',
      units: 'METRIC',
    }),
  });
  if (!res.ok) throw new Error('לא הצלחנו לחשב מסלול. אפשר לנווט ב-Google Maps.');

  const data = (await res.json()) as {
    routes?: { distanceMeters?: number; duration?: string; polyline?: { encodedPolyline?: string } }[];
  };
  const route = data.routes?.[0];
  const encoded = route?.polyline?.encodedPolyline;
  if (!route || !encoded) throw new Error('לא נמצא מסלול נסיעה לעמדה הזו.');

  return {
    path: decodePolyline(encoded),
    distanceKm: (route.distanceMeters ?? 0) / 1000,
    minutes: Math.max(1, Math.round(parseFloat(route.duration ?? '0') / 60)),
  };
}

// "12 דק׳" או "1 שע׳ 5 דק׳".
export function formatDuration(minutes: number) {
  if (minutes < 60) return `${minutes} דק׳`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} שע׳ ${m} דק׳` : `${h} שע׳`;
}

// פענוח קו מקודד של Google (Encoded Polyline Algorithm, דיוק 5 ספרות).
export function decodePolyline(encoded: string): LatLng[] {
  const points: LatLng[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    for (const axis of [0, 1]) {
      let result = 0;
      let shift = 0;
      let byte: number;
      do {
        byte = encoded.charCodeAt(index++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += delta;
      else lng += delta;
    }
    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }
  return points;
}
