// חיפוש רחוב לפי שם, כדי להזיז אליו את המפה בטופס העמדה (US-46).
// השירות: Photon (חינמי, בלי מפתח, נתוני OpenStreetMap). אין הבטחת זמינות, ולכן תמיד אפשר גם לסמן ידנית.
const PHOTON = 'https://photon.komoot.io/api/';
const TIMEOUT_MS = 6000;
const ISRAEL_BBOX = '34.2,29.4,35.9,33.4';

export type Street = { label: string; lat: number; lng: number };

// מספר הבית לא נשלח: השירות לא מכיר את רובם ומחזיר מקום שגוי, וגם אין סיבה לחשוף את הבית לגורם חיצוני.
export function streetQuery(text: string): string {
  return text
    .trim()
    .replace(/^(רחוב|רח['׳]?)\s+/, '')
    .replace(/(\S)\s+\d+[א-ת]?(?=[\s,]|$)/g, '$1')
    .replace(/[\s,]+/g, ' ')
    .trim();
}

// near: מרכז המפה. כשלא כתבו עיר, רחובות קרובים אליו מופיעים קודם.
export async function searchStreets(text: string, near?: { lat: number; lng: number }): Promise<Street[]> {
  const q = streetQuery(text);
  if (q.length < 2) return [];
  // lang=default: שמות בעברית, גם כשהדפדפן באנגלית.
  const params = new URLSearchParams({ q, limit: '10', bbox: ISRAEL_BBOX, layer: 'street', lang: 'default' });
  if (near) {
    params.set('lat', near.lat.toFixed(2));
    params.set('lon', near.lng.toFixed(2));
  }
  const response = await fetch(`${PHOTON}?${params}`, { signal: AbortSignal.timeout(TIMEOUT_MS) });
  if (!response.ok) throw new Error(`Photon ${response.status}`);
  const { features } = (await response.json()) as {
    features: { geometry: { coordinates: [number, number] }; properties: { name?: string; city?: string } }[];
  };

  // רחוב ארוך חוזר כמה פעמים (מקטעים), והעיר נכתבת עם מקף או בלי. מציגים כל רחוב פעם אחת.
  const streets = new Map<string, Street>();
  for (const { geometry, properties } of features) {
    const label = [properties.name, properties.city].filter(Boolean).join(', ');
    const key = label.replace(/[-־–\s]+/g, ' ');
    const [lng, lat] = geometry.coordinates;
    if (label && !streets.has(key)) streets.set(key, { label, lat, lng });
  }
  return [...streets.values()].slice(0, 5);
}
