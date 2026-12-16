// בחירת נקודה על מפה: לחיצה, גרירת הסמן, או "המיקום שלי" (US-46). חיפוש רחוב רק מזיז את המפה.
// shortcut: המפה עצמה רק באתר; בטלפון מותקן יש רק "המיקום שלי", עד שמוסיפים ספריית מפה ל-native.
import 'maplibre-gl/dist/maplibre-gl.css';

import * as Location from 'expo-location';
import type { Map, Marker } from 'maplibre-gl';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { Chip, Field, Message, PrimaryButton, colors, radius, styles } from '@/components/ui';
import { Street, searchStreets } from '@/lib/stations/addressSearch';

// מעל זה (במטרים) המיקום של הדפדפן הוא ניחוש לפי הרשת, ויכול לטעות בקילומטרים.
const MAX_ACCURACY_M = 100;

export type Point = { lat: number; lng: number };

const BEER_SHEVA: Point = { lat: 31.252, lng: 34.791 };
const MAP_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
// בלי התוסף הזה שמות רחובות בעברית מוצגים הפוך.
const RTL_PLUGIN = 'https://unpkg.com/@mapbox/mapbox-gl-rtl-text@0.3.0/dist/mapbox-gl-rtl-text.js';

export function MapPicker({ value, onChange }: { value: Point | null; onChange: (point: Point) => void }) {
  const container = useRef<ComponentRef<typeof View>>(null);
  const map = useRef<Map | null>(null);
  const marker = useRef<Marker | null>(null);
  const latest = useRef({ value, onChange });
  latest.current = { value, onChange };
  const [ready, setReady] = useState(false);
  const [mapFailed, setMapFailed] = useState(false); // למשל דפדפן בלי WebGL
  const [locating, setLocating] = useState(false);
  const [query, setQuery] = useState('');
  const [streets, setStreets] = useState<Street[]>([]);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web') return;
    let cancelled = false;
    import('maplibre-gl')
      .then(({ default: maplibre }) => {
        if (cancelled) return;
        if (maplibre.getRTLTextPluginStatus() === 'unavailable') maplibre.setRTLTextPlugin(RTL_PLUGIN, true);
        const start = latest.current.value;
        const m = new maplibre.Map({
          container: container.current as unknown as HTMLElement,
          style: MAP_STYLE,
          center: start ?? BEER_SHEVA,
          zoom: start ? 16 : 12,
        });
        m.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-left');
        m.on('click', (e) => latest.current.onChange({ lat: e.lngLat.lat, lng: e.lngLat.lng }));
        const pin = new maplibre.Marker({ color: colors.primaryDark, draggable: true });
        pin.on('dragend', () => {
          const { lat, lng } = pin.getLngLat();
          latest.current.onChange({ lat, lng });
        });
        map.current = m;
        marker.current = pin;
        setReady(true);
      })
      .catch(() => !cancelled && setMapFailed(true));
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // נבחרה נקודה: הודעה קודמת כבר לא רלוונטית.
  useEffect(() => {
    if (value) setError(null);
  }, [value]);

  useEffect(() => {
    if (!ready || !map.current || !marker.current) return;
    if (value) marker.current.setLngLat(value).addTo(map.current);
    else marker.current.remove();
  }, [ready, value]);

  function goToStreet({ lat, lng }: Street) {
    setStreets([]);
    map.current?.flyTo({ center: { lat, lng }, zoom: 16 });
  }

  async function search() {
    if (searching) return;
    setError(null);
    setStreets([]);
    setSearching(true);
    try {
      const found = await searchStreets(query, map.current?.getCenter());
      if (found.length === 1) goToStreet(found[0]);
      else if (found.length) setStreets(found);
      else setError('לא מצאנו את הרחוב. כתבו רחוב ועיר, או סמנו על המפה.');
    } catch {
      setError('החיפוש לא זמין כרגע. אפשר לסמן על המפה.');
    } finally {
      setSearching(false);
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
        map.current?.flyTo({ center: point, zoom: 13 });
        setError(
          map.current
            ? 'המיקום שהתקבל לא מספיק מדויק. לחצו על המפה במקום הנכון.'
            : 'המיקום שהתקבל לא מספיק מדויק. נסו מהטלפון, ליד העמדה.',
        );
        return;
      }
      onChange(point);
      map.current?.flyTo({ center: point, zoom: 16 });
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
            label="חיפוש רחוב"
            placeholder="רחוב ועיר, למשל: ביאליק, באר שבע"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={search}
            returnKeyType="search"
            maxLength={100}
          />
          <PrimaryButton title="חיפוש על המפה" variant="outline" onPress={search} loading={searching} />
          {streets.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {streets.map((street) => (
                <Chip key={street.label} label={street.label} active={false} onPress={() => goToStreet(street)} />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
      {Platform.OS === 'web' && !mapFailed ? (
        <View
          ref={container}
          accessibilityLabel="מפה לבחירת מיקום העמדה"
          style={{ height: 280, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.field }}
        />
      ) : null}
      {mapFailed ? (
        <Message text='המפה לא נטענה בדפדפן הזה. הפעילו "האצת גרפיקה" בהגדרות הדפדפן, או נסו בדפדפן אחר.' />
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
