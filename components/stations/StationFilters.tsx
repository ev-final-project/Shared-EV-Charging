// שורת המסננים של העמדות, משותפת לרשימה ולמפה במסך מלא (US-21).
import { ScrollView, Text, View } from 'react-native';

import { Chip, colors } from '@/components/ui';
import { Filters, setFilters, useFilters } from '@/lib/stations/nearby';

const KINDS: { key: Filters['kind']; label: string }[] = [
  { key: 'all', label: 'הכול' },
  { key: 'private', label: 'ביתיות' },
  { key: 'public', label: 'ציבוריות' },
];
const DISTANCES = [30, 10, 5];

export function StationFilters() {
  const f = useFilters();
  // לחיצה חוזרת על המרחק עוברת לבא בתור: 30, 10, 5.
  const nextKm = DISTANCES[(DISTANCES.indexOf(f.maxKm) + 1) % DISTANCES.length];
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 20, alignItems: 'center' }}
      accessibilityLabel="סינון עמדות">
      {KINDS.map(({ key, label }) => (
        <Chip key={key} label={label} active={f.kind === key} onPress={() => setFilters({ kind: key, ...(key === 'private' ? {} : { freeNow: false }) })} />
      ))}
      <View style={{ width: 1, height: 24, backgroundColor: colors.border }} />
      {/* רק לביתיות יש נתוני זמינות, ולכן הסינון הזה עובר אליהן */}
      <Chip label="פנויות עכשיו" active={f.freeNow} onPress={() => setFilters(f.freeNow ? { freeNow: false } : { freeNow: true, kind: 'private' })} />
      <Chip label="טעינה מהירה" active={f.fast} onPress={() => setFilters({ fast: !f.fast })} />
      <Chip label={`עד ${f.maxKm} ק״מ`} active={f.maxKm < 30} onPress={() => setFilters({ maxKm: nextKm })} />
    </ScrollView>
  );
}

export function FilterNote() {
  const f = useFilters();
  return f.freeNow ? <Text style={{ fontSize: 13, color: colors.muted }}>לעמדות ציבוריות אין מידע על זמינות, ולכן מוצגות רק ביתיות.</Text> : null;
}
