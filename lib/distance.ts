// טווחי מרחק וצבעים לעמדות (US-113). משותף לרשימה ולמפה, כדי שהצבעים יהיו זהים.
// 0–5 ירוק, 5–10 כתום, מעל 10 אדום. הצבעים עוברים ניגודיות WCAG AA על הרקע הבהיר שלהם.
export const DISTANCE_BANDS = [
  { max: 5, label: '0–5 ק״מ', note: 'הכי קרוב', color: '#047857', soft: '#ECFDF5' },
  { max: 10, label: 'מעל 5 ק״מ', note: 'תצטרכו לנסוע עוד קצת', color: '#B45309', soft: '#FFF7ED' },
  { max: Infinity, label: 'מעל 10 ק״מ', note: 'הכי רחוק שאנחנו יכולים להציע', color: '#B91C1C', soft: '#FEF2F2' },
];

export type Band = (typeof DISTANCE_BANDS)[number];

export function distanceBand(km: number): Band {
  return DISTANCE_BANDS.find((b) => km < b.max) ?? DISTANCE_BANDS[DISTANCE_BANDS.length - 1];
}
