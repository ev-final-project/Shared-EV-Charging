// בחירת נקודה על מפה: לחיצה, גרירת הסמן, או "המיקום שלי" (US-46).
// shortcut: המפה עצמה רק באתר; בטלפון מותקן יש רק "המיקום שלי", עד שמוסיפים ספריית מפה ל-native.
import 'maplibre-gl/dist/maplibre-gl.css';

import * as Location from 'expo-location';
import type { Map, Marker } from 'maplibre-gl';
import { ComponentRef, useEffect, useRef, useState } from 'react';
import { Platform, Text, View } from 'react-native';

import { Message, PrimaryButton, colors, radius, styles } from '@/components/ui';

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
  const [locating, setLocating] = useState(false);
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
      .catch(() => setError('לא הצלחנו לטעון את המפה. אפשר להשתמש ב"המיקום שלי".'));
    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (!ready || !map.current || !marker.current) return;
    if (value) marker.current.setLngLat(value).addTo(map.current);
    else marker.current.remove();
  }, [ready, value]);

  async function useMyLocation() {
    setError(null);
    setLocating(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') throw new Error();
      const { coords } = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
      const point = { lat: coords.latitude, lng: coords.longitude };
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
      {Platform.OS === 'web' ? (
        <View
          ref={container}
          accessibilityLabel="מפה לבחירת מיקום העמדה"
          style={{ height: 280, borderRadius: radius.md, overflow: 'hidden', backgroundColor: colors.field }}
        />
      ) : null}
      <Text style={{ fontSize: 13, color: value ? colors.success : colors.muted }}>
        {value ? 'המיקום נבחר. אפשר לגרור את הסמן לדיוק.' : 'לחצו על המפה במקום שבו נמצאת העמדה.'}
      </Text>
      <PrimaryButton title="המיקום שלי" variant="ghost" onPress={useMyLocation} loading={locating} />
      <Message text={error} />
    </View>
  );
}
