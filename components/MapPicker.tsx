/// <reference types="google.maps" />
// מיקום העמדה (US-46): הכתובת נבחרת רק מההצעות של Google Maps, והמיקום שלה הוא מיקום העמדה.
// טקסט שלא נבחר מהרשימה לא נחשב כתובת. אחרי הבחירה אפשר לכוונן את הסיכה עד MAX_NUDGE_M מהנקודה של Google
// (למשל לחניה בחצר), בלחיצה על המפה או בגרירה.
// המפה עצמה רק באתר; בטלפון מותקן הכתובת לבדה קובעת את המיקום.
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { Field, Icon, Message, colors, radius } from '@/components/ui';
import { GOOGLE_MAPS_KEY, GOOGLE_MAP_ID, hasGoogleMaps } from '@/lib/maps/google';
import { Address, MIN_QUERY, PlaceDetails, locateAddress, newSearchSession, suggestAddresses } from '@/lib/stations/addressSearch';

// כמה מטרים מותר להזיז את הסיכה מהמיקום של Google.
export const MAX_NUDGE_M = 150;

// כמה מחכים אחרי ההקלדה לפני שמחפשים.
const TYPING_PAUSE_MS = 300;

export type Point = { lat: number; lng: number };
// הכתובת שנבחרה (מ-Google) ומיקום העמדה (הנקודה של Google, אולי מכווננת מעט).
export type PickedPlace = PlaceDetails & { point: Point };

type MapsLibrary = typeof import('@vis.gl/react-google-maps');

// מרחק במטרים בין שתי נקודות (קרוב מספיק לטווחים קצרים).
function metersBetween(a: Point, b: Point) {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng) * Math.cos(toRad((a.lat + b.lat) / 2));
  return 6371000 * Math.hypot(dLat, dLng);
}

export function MapPicker({ value, onChange }: { value: PickedPlace | null; onChange: (place: PickedPlace | null) => void }) {
  const session = useRef(newSearchSession());
  const [library, setLibrary] = useState<MapsLibrary | null>(null);
  const [mapFailed, setMapFailed] = useState(!hasGoogleMaps);
  const [query, setQuery] = useState(value?.address ?? '');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  // הספרייה נטענת רק באתר, ולכן לא ב-import רגיל.
  useEffect(() => {
    if (Platform.OS !== 'web' || !hasGoogleMaps) return;
    let cancelled = false;
    import('@vis.gl/react-google-maps')
      .then((loaded) => !cancelled && setLibrary(loaded))
      .catch(() => !cancelled && setMapFailed(true));
    return () => {
      cancelled = true;
    };
  }, []);

  // הצעות בזמן ההקלדה. תשובה שהגיעה אחרי שהטקסט השתנה לא מוצגת.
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

  // שינוי בטקסט אחרי בחירה מבטל את הבחירה: צריך לבחור שוב מהרשימה.
  function type(text: string) {
    setQuery(text);
    setNote(null);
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
      onChange({ ...place, point: { lat: place.lat, lng: place.lng } });
    } catch {
      setError('לא הצלחנו לטעון את הכתובת. נסו שוב.');
    }
  }

  // כיוונון: עד MAX_NUDGE_M מהנקודה של Google.
  function nudge(point: Point) {
    if (!value) return;
    if (metersBetween(value, point) > MAX_NUDGE_M) {
      setNote(`אפשר להזיז את הסיכה עד ${MAX_NUDGE_M} מ' מהכתובת. לעמדה בכתובת אחרת, בחרו כתובת אחרת.`);
      onChange({ ...value });
      return;
    }
    setNote(null);
    onChange({ ...value, point });
  }

  return (
    <View style={{ gap: 8 }}>
      <Field
        label="כתובת העמדה (מתוך Google Maps, לא מוצגת לנהגים)"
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
      {!value && query.trim().length >= MIN_QUERY && !addresses.length && !error ? (
        <Text style={{ fontSize: 13, color: colors.muted }}>בחרו את הכתובת מהרשימה של Google.</Text>
      ) : null}

      {value && Platform.OS === 'web' && !mapFailed ? (
        <View
          accessibilityLabel="מפה לכיוונון מיקום העמדה"
          style={{ height: 240, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.field }}>
          {library ? (
            <library.APIProvider apiKey={GOOGLE_MAPS_KEY} language="he" region="IL" onError={() => setMapFailed(true)}>
              <library.Map
                key={value.placeId}
                style={{ width: '100%', height: '100%' }}
                mapId={GOOGLE_MAP_ID}
                defaultCenter={value.point}
                defaultZoom={18}
                gestureHandling="greedy"
                disableDefaultUI
                zoomControl
                clickableIcons={false}
                onClick={(e) => e.detail.latLng && nudge(e.detail.latLng)}>
                <library.AdvancedMarker
                  position={value.point}
                  title="מיקום העמדה"
                  draggable
                  onDragEnd={(e) => e.latLng && nudge(e.latLng.toJSON())}>
                  <library.Pin background={colors.primaryDark} borderColor="#fff" glyphColor="#fff" />
                </library.AdvancedMarker>
              </library.Map>
            </library.APIProvider>
          ) : null}
        </View>
      ) : null}
      {mapFailed && value ? <Message text="המפה לא נטענה. המיקום נקבע לפי הכתובת." kind="success" /> : null}
      {value ? (
        <Text style={{ fontSize: 13, color: colors.success }}>
          {Platform.OS === 'web' && !mapFailed
            ? `הכתובת נבחרה. אפשר לגרור את הסיכה עד ${MAX_NUDGE_M} מ', למשל למקום החניה.`
            : 'הכתובת נבחרה.'}
        </Text>
      ) : null}
      <Message text={note ?? error} />
    </View>
  );
}
