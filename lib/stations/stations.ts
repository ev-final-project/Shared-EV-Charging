// שמירה של עמדות מארחים: פרטים, מיקום מדויק, תמונות ופרסום (US-44 עד US-48, US-50).
// ההרשאות נאכפות במסד הנתונים: רק מארח מאושר מוסיף, ורק לעמדות שלו.
import { currentUser, supabase } from '@/lib/supabase';

const BUCKET = 'station-photos';

export const CONNECTORS = {
  type2: 'Type 2',
  ccs2: 'CCS2',
  chademo: 'CHAdeMO',
  type1: 'Type 1',
  socket: 'שקע ביתי',
} as const;

export type Connector = keyof typeof CONNECTORS;

export type StationDetails = {
  name: string;
  description: string | null;
  area: string; // עיר או שכונה, גלוי לכולם
  connector_type: Connector;
  power_kw: number;
  price_per_hour: number;
};

export type StationLocation = { address: string; lat: number; lng: number };

// עמדה חדשה נשמרת תמיד כטיוטה.
export async function createStation(details: StationDetails): Promise<string> {
  const { data, error } = await supabase.from('stations').insert(details).select('id').single();
  if (error) throw error;
  return data.id;
}

export async function updateStation(id: string, details: StationDetails): Promise<void> {
  const { error } = await supabase.from('stations').update(details).eq('id', id);
  if (error) throw error;
}

// לא upsert: אין הרשאה לעדכן את station_id.
export async function saveLocation(stationId: string, location: StationLocation): Promise<void> {
  const table = () => supabase.from('station_locations');
  const { data, error } = await table().update(location).eq('station_id', stationId).select('station_id');
  if (error) throw error;
  if (data.length) return;
  const { error: insertError } = await table().insert({ station_id: stationId, ...location });
  if (insertError) throw insertError;
}

export async function addPhoto(stationId: string, uri: string, mimeType: string): Promise<void> {
  const user = await currentUser();
  if (!user) throw new Error('לא מחוברים.');
  const name = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${mimeType.split('/')[1]}`;
  const path = `${user.id}/${stationId}/${name}`;
  const body = await (await fetch(uri)).arrayBuffer();
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: mimeType });
  if (error) throw error;
  const { error: rowError } = await supabase.from('station_photos').insert({ station_id: stationId, path });
  if (rowError) {
    await supabase.storage.from(BUCKET).remove([path]); // לא משאירים קובץ בלי רשומה
    throw rowError;
  }
}

export async function publishStation(id: string): Promise<void> {
  const { error } = await supabase.from('stations').update({ status: 'active' }).eq('id', id);
  if (error) throw error;
}

// ---- הנחיות הספק לעמדה (US-49, US-54): מתי פתוחה, כמה זמן, ומה חשוב בתור ----
export type StationRules = {
  open_days: number[] | null; // 0 = ראשון. null = עוד לא הוגדר, והעמדה סגורה
  open_from: string; // HH:MM:SS
  open_to: string;
  max_minutes: number;
  distance_weight: number; // אחוז הקרבה בציון; השאר לטעינה קצרה
};

export type StationStatus = 'draft' | 'active' | 'inactive' | 'suspended';
export type MyStation = StationRules & { id: string; name: string; area: string; status: StationStatus };

const RULES = 'open_days, open_from, open_to, max_minutes, distance_weight';

// הסינון לפי host_id נחוץ: כל מחובר רואה גם עמדות פעילות של אחרים.
export async function listMyStations(): Promise<MyStation[]> {
  const user = await currentUser();
  if (!user) throw new Error('לא מחוברים.');
  const { data, error } = await supabase
    .from('stations')
    .select(`id, name, area, status, ${RULES}`)
    .eq('host_id', user.id)
    .order('created_at');
  if (error) throw new Error('לא הצלחנו לטעון את העמדות שלך. נסו שוב.');
  return data;
}

export async function saveRules(id: string, rules: StationRules): Promise<void> {
  const { data, error } = await supabase.from('stations').update(rules).eq('id', id).select('id');
  if (error || !data.length) throw new Error('ההנחיות לא נשמרו. נסו שוב.');
}

// מה שנהג רואה לפני הזמנה: בלי כתובת מדויקת.
export type StationInfo = StationDetails & Pick<StationRules, 'open_days' | 'max_minutes'> & { id: string; photos: string[] };

export async function getStation(id: string): Promise<StationInfo> {
  const { data, error } = await supabase
    .from('stations')
    .select('id, name, description, area, connector_type, power_kw, price_per_hour, open_days, max_minutes, station_photos(path)')
    .eq('id', id)
    .maybeSingle();
  if (error || !data) throw new Error('העמדה לא נמצאה או שאינה פעילה כרגע.');
  const { station_photos, ...station } = data;
  return { ...station, photos: station_photos.map((p) => supabase.storage.from(BUCKET).getPublicUrl(p.path).data.publicUrl) };
}
