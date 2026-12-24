// ניהול העמדות של הספק: העמדות שלי, פתיחה וסגירה, שעות קבועות, הטופס והגדרות התור.
// ההרשאות נאכפות במסד הנתונים (רק הבעלים, ורק ספק מאומת להגדרות התור).
import { listFiles } from '@/lib/account';
import { currentUser, supabase } from '@/lib/supabase';

export type ManualState = 'auto' | 'open' | 'closed';

export type MyStation = {
  id: string;
  name: string;
  area: string;
  status: 'draft' | 'active' | 'inactive' | 'suspended';
  manual_state: ManualState;
  address: string | null;
  lat: number | null;
  lng: number | null;
  is_open: boolean;
  is_busy: boolean;
  form_complete: boolean;
  waiting: number;
};

export async function myStations(): Promise<MyStation[]> {
  const { data, error } = await supabase.rpc('my_stations');
  if (error) throw error;
  return data ?? [];
}

// פתיחה/סגירה ידנית, או חזרה לשעות. סגירה נדחית כשנהג בדרך (הודעה מהמסד).
export async function setManualState(stationId: string, state: ManualState): Promise<void> {
  const { error } = await supabase.rpc('set_station_manual_state', { p_station: stationId, p_state: state });
  if (error) throw new Error(error.message);
}

// ---------- מחיקת עמדה ----------
// מחיקה מלאה של עמדה: קודם העמדה במסד (נחסם כשנהג בדרך או מטעין), ואז הקבצים שלה באחסון.
// במסד נמחקים איתה גם המיקום, השעות, הטופס, הבקשות, הצ'אטים וההיסטוריה.
// הקבצים אחרי המסד, כדי שמחיקה שנחסמה לא תמחק תמונות. ההרשאה לאחסון לפי תיקיית הבעלים, ולכן עובדת גם אחרי.
export async function deleteStation(stationId: string): Promise<void> {
  const user = await currentUser();
  if (!user) throw new Error('לא מחוברים.');
  const { error } = await supabase.rpc('delete_station', { p_id: stationId });
  if (error) {
    if (error.message.includes('station busy')) throw new Error('נהג בדרך לעמדה או מטעין בה עכשיו. אפשר למחוק אחרי שהטעינה תסתיים.');
    throw new Error('העמדה לא נמחקה. נסו שוב.');
  }
  for (const bucket of ['station-photos', 'station-form']) {
    const paths = await listFiles(bucket, `${user.id}/${stationId}`).catch(() => [] as string[]);
    if (paths.length) await supabase.storage.from(bucket).remove(paths);
  }
}

// ---------- שעות קבועות ----------
// weekday: 0 = ראשון. opens/closes: "HH:MM".
export type DayHours = { weekday: number; opens: string; closes: string };

export const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];

export async function getHours(stationId: string): Promise<DayHours[]> {
  const { data, error } = await supabase.from('station_hours').select('weekday, opens, closes').eq('station_id', stationId).order('weekday');
  if (error) throw error;
  return data.map((d) => ({ weekday: d.weekday, opens: d.opens.slice(0, 5), closes: d.closes.slice(0, 5) }));
}

// מחליף את כל השעות של העמדה.
export async function saveHours(stationId: string, hours: DayHours[]): Promise<void> {
  const { error } = await supabase.from('station_hours').delete().eq('station_id', stationId);
  if (error) throw error;
  if (!hours.length) return;
  const { error: insertError } = await supabase.from('station_hours').insert(hours.map((h) => ({ station_id: stationId, ...h })));
  if (insertError) throw insertError;
}

// ---------- הטופס ----------
export type FormQuestion = { id: string; text: string; kind: 'text' | 'photo'; required: boolean; sort: number; active: boolean };
export type FormAnswer = { question_id: string; answer_text: string | null; photo_path: string | null };

const FORM_BUCKET = 'station-form';

export async function listQuestions(includeInactive = false): Promise<FormQuestion[]> {
  let q = supabase.from('host_form_questions').select('id, text, kind, required, sort, active').order('sort').order('created_at');
  if (!includeInactive) q = q.eq('active', true);
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

export async function getAnswers(stationId: string): Promise<FormAnswer[]> {
  const { data, error } = await supabase.from('station_form_answers').select('question_id, answer_text, photo_path').eq('station_id', stationId);
  if (error) throw error;
  return data;
}

export async function saveAnswer(stationId: string, answer: FormAnswer): Promise<void> {
  const { error } = await supabase
    .from('station_form_answers')
    .upsert({ station_id: stationId, ...answer, updated_at: new Date().toISOString() }, { onConflict: 'station_id,question_id' });
  if (error) throw error;
}

export async function deleteAnswer(stationId: string, questionId: string): Promise<void> {
  const { error } = await supabase.from('station_form_answers').delete().eq('station_id', stationId).eq('question_id', questionId);
  if (error) throw error;
}

// תמונה לתשובה: <host_id>/<station_id>/<קובץ> בבאקט הפרטי. מחזיר את הנתיב.
export async function uploadFormPhoto(stationId: string, uri: string, mimeType: string): Promise<string> {
  const user = await currentUser();
  if (!user) throw new Error('לא מחוברים.');
  const path = `${user.id}/${stationId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${mimeType.split('/')[1]}`;
  const body = await (await fetch(uri)).arrayBuffer();
  const { error } = await supabase.storage.from(FORM_BUCKET).upload(path, body, { contentType: mimeType });
  if (error) throw error;
  return path;
}

// קישור זמני לתמונה (הבאקט פרטי: רק הבעלים והנהג שאושר).
export async function formPhotoUrl(path: string): Promise<string | null> {
  const { data } = await supabase.storage.from(FORM_BUCKET).createSignedUrl(path, 60 * 60);
  return data?.signedUrl ?? null;
}

// ---------- אדמין: שאלות הטופס ----------
export async function addQuestion(q: Omit<FormQuestion, 'id' | 'active'>): Promise<void> {
  const { error } = await supabase.from('host_form_questions').insert(q);
  if (error) throw error;
}

export async function updateQuestion(id: string, changes: Partial<Omit<FormQuestion, 'id'>>): Promise<void> {
  const { error } = await supabase.from('host_form_questions').update(changes).eq('id', id);
  if (error) throw error;
}

// ---------- הגדרות התור ----------
// כמה משקל (באחוזים) לזמן ההגעה וכמה לזמן הטעינה המבוקש. תמיד יחד 100.
export type QueueWeights = { arrival_weight: number; charge_weight: number };
export const DEFAULT_WEIGHTS: QueueWeights = { arrival_weight: 55, charge_weight: 45 };

export async function getQueueWeights(): Promise<QueueWeights> {
  const { data, error } = await supabase.from('host_queue_settings').select('arrival_weight, charge_weight').maybeSingle();
  if (error) throw error;
  return data ?? DEFAULT_WEIGHTS;
}

export async function saveQueueWeights(weights: QueueWeights): Promise<void> {
  if (weights.arrival_weight + weights.charge_weight !== 100) throw new Error('סך המשקלים חייב להיות 100%.');
  const { error } = await supabase.from('host_queue_settings').upsert(weights, { onConflict: 'host_id' });
  if (error) throw error;
}
