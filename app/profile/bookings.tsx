// ההזמנות שלי: נכנסים מהפרופיל (שורה "ההזמנות שלי"), לא מסרגל הטאבים.
// כל בקשות הטעינה שלי, הפעילה למעלה ואחריה הקודמות (US-33 עד US-36). לחיצה על קודמת פותחת את כל הפרטים.
import { HistoryList } from '@/components/charging/HistoryList';

export default function MyBookingsScreen() {
  return <HistoryList asHost={false} />;
}
