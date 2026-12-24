// שדה כתובת בית: הכתובת נבחרת רק מההצעות של Google (Places, ב-REST), בלי מפה.
// אותו חיפוש כמו בבוחר המיקום של העמדה (lib/stations/addressSearch.ts). טקסט שלא נבחר מהרשימה לא נחשב כתובת.
import { useEffect, useRef, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Field, Icon, Message, colors, radius } from '@/components/ui';
import type { Home } from '@/lib/profile';
import { Address, MIN_QUERY, locateAddress, newSearchSession, suggestAddresses } from '@/lib/stations/addressSearch';

const TYPING_PAUSE_MS = 300;

export function AddressField({ label, value, onChange }: { label: string; value: Home | null; onChange: (home: Home | null) => void }) {
  const session = useRef(newSearchSession());
  const [query, setQuery] = useState(value?.address ?? '');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [error, setError] = useState<string | null>(null);

  // כתובת שמורה שנטענה אחרי שהשדה כבר הוצג.
  useEffect(() => {
    if (value && !query) setQuery(value.address);
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setAddresses([]);
    setError(null);
    if (value && query === value.address) return;
    if (query.trim().length < MIN_QUERY) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const found = await suggestAddresses(query, session.current);
        if (cancelled) return;
        setAddresses(found);
        setError(found.length ? null : 'Google Maps לא מכיר את הכתובת הזו. נסו לכתוב רחוב, מספר ועיר.');
      } catch {
        if (!cancelled) setError('החיפוש לא זמין כרגע. נסו שוב בעוד רגע.');
      }
    }, TYPING_PAUSE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, value]);

  function type(text: string) {
    setQuery(text);
    if (value && text !== value.address) onChange(null);
  }

  async function pick({ placeId }: Address) {
    setError(null);
    setAddresses([]);
    const current = session.current;
    session.current = newSearchSession();
    try {
      const place = await locateAddress(placeId, current);
      setQuery(place.address);
      onChange({ address: place.address, place_id: place.placeId, lat: place.lat, lng: place.lng });
    } catch {
      setError('לא הצלחנו לטעון את הכתובת. נסו שוב.');
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <Field
        label={label}
        placeholder="רחוב, מספר ועיר"
        value={query}
        onChangeText={type}
        onSubmitEditing={() => addresses[0] && pick(addresses[0])}
        returnKeyType="search"
        autoComplete="off"
        maxLength={150}
      />
      {addresses.length ? (
        <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: 'hidden' }}>
          {addresses.map((address, i) => (
            <Pressable
              key={address.placeId}
              accessibilityRole="button"
              accessibilityLabel={`בחירת הכתובת ${address.label}`}
              onPress={() => pick(address)}
              style={({ pressed }) => [
                { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingVertical: 10 },
                i > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                pressed && { backgroundColor: colors.field },
              ]}>
              <Icon name={{ ios: 'mappin.and.ellipse', android: 'location_on', web: 'location_on' }} size={18} color={colors.muted} />
              <Text style={{ flex: 1, fontSize: 15, color: colors.text }}>{address.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {value ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Icon name={{ ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' }} size={16} color={colors.success} />
          <Text style={{ fontSize: 13, color: colors.success, fontWeight: '600' }}>הכתובת נבחרה</Text>
        </View>
      ) : null}
      <Message text={error} />
    </View>
  );
}
