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

// place_id: הכתובת נבחרה מההצעות של Google (חובה בעמדה חדשה).
export type StationLocation = { address: string; lat: number; lng: number; place_id: string };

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
