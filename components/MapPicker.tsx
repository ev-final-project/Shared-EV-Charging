/// <reference types="google.maps" />
// בחירת נקודה על מפת Google: לחיצה, גרירת הסמן, או "המיקום שלי" (US-46). חיפוש כתובת רק מזיז את המפה.
// shortcut: המפה עצמה רק באתר; בטלפון מותקן יש רק "המיקום שלי", עד שמוסיפים ספריית מפה ל-native.
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { Field, Message, PrimaryButton, colors, radius, styles } from '@/components/ui';
import { GOOGLE_MAPS_KEY, GOOGLE_MAP_ID, hasGoogleMaps } from '@/lib/maps/google';
import { Address, MIN_QUERY, locateAddress, newSearchSession, suggestAddresses } from '@/lib/stations/addressSearch';

// מעל זה (במטרים) המיקום של הדפדפן הוא ניחוש לפי הרשת, ויכול לטעות בקילומטרים.
const MAX_ACCURACY_M = 100;

// כמה מחכים אחרי ההקלדה לפני שמחפשים.
const TYPING_PAUSE_MS = 300;

export type Point = { lat: number; lng: number };
type MapsLibrary = typeof import('@vis.gl/react-google-maps');

const BEER_SHEVA: Point = { lat: 31.252, lng: 34.791 };

export function MapPicker({ value, onChange }: { value: Point | null; onChange: (point: Point) => void }) {
  const map = useRef<google.maps.Map | null>(null);
  const start = useRef(value);
  const session = useRef(newSearchSession());
  const [library, setLibrary] = useState<MapsLibrary | null>(null);
  const [ready, setReady] = useState(false);
  const [mapFailed, setMapFailed] = useState(!hasGoogleMaps);
  const [locating, setLocating] = useState(false);
  const [query, setQuery] = useState('');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [error, setError] = useState<string | null>(null);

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

  // נבחרה נקודה: הודעה קודמת כבר לא רלוונטית.
  useEffect(() => {
    if (value) setError(null);
  }, [value]);

  // הצעות בזמן ההקלדה. תשובה שהגיעה אחרי שהטקסט השתנה לא מוצגת.
  useEffect(() => {
    setAddresses([]);
    setError(null);
    if (query.trim().length < MIN_QUERY) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const found = await suggestAddresses(query, session.current, map.current?.getCenter()?.toJSON());
        if (cancelled) return;
        setAddresses(found);
        setError(found.length ? null : 'לא מצאנו את הכתובת. כתבו רחוב ועיר, או סמנו על המפה.');
      } catch {
        if (!cancelled) setError('החיפוש לא זמין כרגע. אפשר לסמן על המפה.');
      }
    }, TYPING_PAUSE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  function moveTo(point: Point, zoom: number) {
    map.current?.setCenter(point);
    map.current?.setZoom(zoom);
  }

  async function goToAddress({ placeId }: Address) {
    setError(null);
    setAddresses([]);
    const current = session.current;
    session.current = newSearchSession();
    try {
      moveTo(await locateAddress(placeId, current), 18);
    } catch {
      setError('החיפוש לא זמין כרגע. אפשר לסמן על המפה.');
    }
  }

  async function useMyLocation() {
    setError(null);
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error();
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const point = { lat: coords.latitude, lng: coords.longitude };
      if (coords.accuracy == null || coords.accuracy > MAX_ACCURACY_M) {
        moveTo(point, 13);
        setError(
          map.current
            ? 'המיקום שהתקבל לא מספיק מדויק. לחצו על המפה במקום הנכון.'
            : 'המיקום שהתקבל לא מספיק מדויק. נסו מהטלפון, ליד העמדה.',
        );
        return;
      }
      onChange(point);
      moveTo(point, 17);
    } catch {
      setError('לא הצלחנו לקבל את המיקום. אשרו גישה למיקום או בחרו על המפה.');
    } finally {
      setLocating(false);
    }
  }

  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.label}>מיקום העמדה</Text>
      {ready ? (
        <>
          <Field
            label="חיפוש כתובת"
            placeholder="רחוב, מספר ועיר"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => addresses[0] && goToAddress(addresses[0])}
            returnKeyType="search"
            autoComplete="off"
            maxLength={100}
          />
          {addresses.length ? (
            <View style={{ borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.card, overflow: 'hidden' }}>
              {addresses.map((address, i) => (
                <Pressable
                  key={address.placeId}
                  accessibilityRole="button"
                  accessibilityLabel={`הצגה על המפה: ${address.label}`}
                  onPress={() => goToAddress(address)}
                  style={({ pressed }) => [
                    { minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, paddingVertical: 10 },
                    i > 0 && { borderTopWidth: 1, borderTopColor: colors.border },
                    pressed && { backgroundColor: colors.field },
                  ]}>
                  <Text style={{ fontSize: 15, color: colors.text }}>{address.label}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
        </>
      ) : null}
      {Platform.OS === 'web' && !mapFailed ? (
        <View
          accessibilityLabel="מפה לבחירת מיקום העמדה"
          style={{ height: 280, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.field }}>
          {library ? (
            <library.APIProvider apiKey={GOOGLE_MAPS_KEY} language="he" region="IL" onError={() => setMapFailed(true)}>
              <library.Map
                style={{ width: '100%', height: '100%' }}
                mapId={GOOGLE_MAP_ID}
                defaultCenter={start.current ?? BEER_SHEVA}
                defaultZoom={start.current ? 17 : 12}
                gestureHandling="greedy"
                disableDefaultUI
                zoomControl
                clickableIcons={false}
                onClick={(e) => e.detail.latLng && onChange(e.detail.latLng)}>
                <MapHandle
                  useMap={library.useMap}
                  onMap={(m) => {
                    map.current = m;
                    setReady(m !== null);
                  }}
                />
                {value ? (
                  <library.AdvancedMarker
                    position={value}
                    title="מיקום העמדה"
                    draggable
                    onDragEnd={(e) => e.latLng && onChange(e.latLng.toJSON())}>
                    <library.Pin background={colors.primaryDark} borderColor="#fff" glyphColor="#fff" />
                  </library.AdvancedMarker>
                ) : null}
              </library.Map>
            </library.APIProvider>
          ) : null}
        </View>
      ) : null}
      {mapFailed ? (
        <Message text="המפה לא נטענה. בדקו את החיבור ורעננו את הדף." />
      ) : null}
      <Text style={{ fontSize: 13, color: value ? colors.success : colors.muted }}>
        {value
          ? ready ? 'המיקום נבחר. אפשר לגרור את הסמן לדיוק.' : 'המיקום נבחר.'
          : ready ? 'לחצו על המפה במקום שבו נמצאת העמדה.' : 'עוד לא נבחר מיקום.'}
      </Text>
      <PrimaryButton title="המיקום שלי" variant="ghost" onPress={useMyLocation} loading={locating} />
      <Message text={error} />
    </View>
  );
}

// מעביר למסך את אובייקט המפה, כדי שהחיפוש ו"המיקום שלי" יוכלו להזיז אותה.
function MapHandle({ useMap, onMap }: { useMap: MapsLibrary['useMap']; onMap: (map: google.maps.Map | null) => void }) {
  const map = useMap();
  const latest = useRef(onMap);
  latest.current = onMap;
  useEffect(() => {
    latest.current(map);
    return () => latest.current(null);
  }, [map]);
  return null;
}
