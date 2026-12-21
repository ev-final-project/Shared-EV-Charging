// הזמנות ותור: הזמנה או כניסה לתור, ביטול, הגעה וסיום (US-31, US-33, US-37, US-39, US-42, US-58 עד US-61, US-103).
// זמן פנוי מאושר מיד, והתור מתקדם לבד. הכללים (שעות, תפיסה כפולה, ציון, פרטיות) נאכפים במסד הנתונים.
import { supabase } from '@/lib/supabase';

export type BookingStatus = 'pending' | 'approved' | 'arrived' | 'completed' | 'rejected' | 'cancelled' | 'expired';

export type Booking = {
  id: string;
  station_id: string;
  station_name: string;
  area: string;
  starts_at: string;
  ends_at: string;
  minutes: number;
  total_price: number;
  note: string | null;
  status: BookingStatus;
  person_name: string; // הצד השני: המארח לנהג, הנהג למארח
  // רק כשההזמנה מאושרת ועוד לא נגמרה
  person_phone: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  // רק למארח
  distance_km: number | null;
  score: number | null;
  queue_place: number | null; // רק למי שבתור
  arrive_by: string | null; // עד מתי לסמן הגעה לפני שהמקום עובר לבא בתור
  extension_asked: boolean;
};

export type Slot = { starts_at: string; state: 'free' | 'busy' };

export type BookingRequest = { stationId: string; startsAt: string; minutes: number; lat: number; lng: number; note: string };

// P0001 = הודעה שכתבנו במסד, בעברית. שגיאה אחרת מוחלפת בהודעה כללית.
async function call<T>(name: string, args: object): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.code === 'P0001' ? error.message : 'הפעולה לא הצליחה. בדקו את החיבור ונסו שוב.');
  return data as T;
}

export const listBookings = (asHost: boolean) => call<Booking[]>('list_bookings', { p_as_host: asHost });

export const stationSlots = (stationId: string, day: string) => call<Slot[]>('station_slots', { p_station: stationId, p_day: day });

export const createBooking = (r: BookingRequest) =>
  call<string>('create_booking', {
    p_station: r.stationId,
    p_start: r.startsAt,
    p_minutes: r.minutes,
    p_lat: r.lat,
    p_lng: r.lng,
    p_note: r.note,
  });

export const rejectBooking = (id: string) => call<void>('reject_booking', { p_id: id });
export const cancelBooking = (id: string) => call<void>('cancel_booking', { p_id: id });
export const arriveBooking = (id: string) => call<void>('arrive_booking', { p_id: id });
export const askExtension = (id: string) => call<void>('ask_extension', { p_id: id });
export const grantExtension = (id: string) => call<void>('grant_extension', { p_id: id });
export const finishBooking = (id: string) => call<void>('finish_booking', { p_id: id });

// תור או הזמנה שעוד קורים, לעומת היסטוריה.
export const isOpen = (b: Booking) => b.status === 'pending' || b.status === 'approved' || b.status === 'arrived';

// ---- זמנים, תמיד לפי שעון ישראל ----
const TZ = 'Asia/Jerusalem';
export const timeText = (iso: string) => new Date(iso).toLocaleTimeString('he-IL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
export const dayText = (iso: string | Date) =>
  new Date(iso).toLocaleDateString('he-IL', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'numeric' });
// YYYY-MM-DD, כמו שהמסד מצפה.
export const dayKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: TZ });

// 050-123 4567 -> 972501234567, הפורמט של WhatsApp.
export const whatsappUrl = (phone: string) => `https://wa.me/${phone.replace(/\D/g, '').replace(/^0/, '972')}`;
