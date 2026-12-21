/// <reference types="google.maps" />
// מפת העמדות של הנהג (Google Maps, באתר): המיקום שלי, וסמן לכל עמדה בצבע לפי מרחק (US-22, US-113).
// לחיצה על סמן בוחרת עמדה; לחיצה על המפה מבטלת את הבחירה.
// כשיש מסלול: זרם חשמלי זורם לאורך הכביש מהנהג אל העמדה (RouteLayer).
import { APILoadingStatus, APIProvider, AdvancedMarker, Map, Pin, useApiLoadingStatus, useMap } from '@vis.gl/react-google-maps';
import { useEffect } from 'react';
import { View } from 'react-native';

import { LOCKED } from '@/components/stations/StationCards';
import { EmptyState } from '@/components/ui';
import { distanceBand } from '@/lib/distance';
import { GOOGLE_MAPS_KEY, GOOGLE_MAP_ID, hasGoogleMaps } from '@/lib/maps/google';
import { LatLng } from '@/lib/maps/route';
import { Station } from '@/lib/stations/nearby';

export type StationMapProps = {
  me: { lat: number; lng: number };
  stations: Station[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  // Google לא נטען (מפתח, חיוב או רשת): המסך מציג רשימה במקום המפה.
  onFail?: () => void;
  // המסלול לעמדה שנבחרה, אם ביקשו ניווט.
  routePath?: LatLng[] | null;
};

export function StationMap({ me, stations, selectedId, onSelect, onFail, routePath }: StationMapProps) {
  if (!hasGoogleMaps) {
    return (
      <EmptyState
        icon={{ ios: 'map', android: 'map', web: 'map' }}
        title="המפה עוד לא מחוברת"
        text="חסר מפתח Google Maps. בינתיים אפשר לעבור לרשימה."
      />
    );
  }

  const selected = stations.find((s) => s.id === selectedId) ?? null;
  return (
    <APIProvider apiKey={GOOGLE_MAPS_KEY} language="he" region="IL">
      <FailureWatch onFail={onFail} />
      <Map
        style={{ width: '100%', height: '100%' }}
        mapId={GOOGLE_MAP_ID}
        defaultCenter={me}
        defaultZoom={13}
        gestureHandling="greedy"
        disableDefaultUI
        zoomControl
        clickableIcons={false}
        onClick={() => onSelect(null)}>
        <AdvancedMarker position={me} title="המיקום שלך" zIndex={1000}>
          <View style={dot} />
        </AdvancedMarker>
        {(routePath ? stations.filter((s) => s.id === selectedId) : stations).map((s) => {
          const band = distanceBand(s.distance_km);
          const isSelected = s.id === selectedId;
          const locked = s.kind === 'private' && s.state !== 'free';
          return (
            <AdvancedMarker
              key={s.id}
              position={{ lat: s.lat, lng: s.lng }}
              title={`${s.name}, ${s.distance_km.toFixed(1)} ק״מ${locked ? ', לא פנויה עכשיו' : ''}`}
              zIndex={isSelected ? 999 : undefined}
              onClick={() => onSelect(s.id)}>
              <Pin
                background={locked ? LOCKED : band.color}
                borderColor="#fff"
                glyphColor="#fff"
                glyphText={locked ? '🔒' : s.kind === 'private' ? '⌂' : undefined}
                scale={isSelected ? 1.35 : 1}
              />
            </AdvancedMarker>
          );
        })}
        {routePath ? <RouteLayer path={routePath} /> : <FollowSelection target={selected} />}
      </Map>
    </APIProvider>
  );
}

function FailureWatch({ onFail }: { onFail?: () => void }) {
  const status = useApiLoadingStatus();
  useEffect(() => {
    if (status === APILoadingStatus.AUTH_FAILURE || status === APILoadingStatus.FAILED) onFail?.();
  }, [status, onFail]);
  // כשהחיוב ב-Google כבוי אין אירוע שגיאה, רק חלון שהיא מוסיפה לדף. הכפתור שלו הוא הסימן היחיד.
  useEffect(() => {
    if (!onFail) return;
    const observer = new MutationObserver(() => {
      if (document.querySelector('.dismissButton')) onFail();
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [onFail]);
  return null;
}

// מזיז את המפה אל העמדה שנבחרה.
function FollowSelection({ target }: { target: Station | null }) {
  const map = useMap();
  useEffect(() => {
    if (map && target) map.panTo({ lat: target.lat, lng: target.lng });
  }, [map, target]);
  return null;
}

// ---- הזרם החשמלי ----

const CURRENT = {
  base: '#047857', // הכבל: ירוק כהה של האפליקציה
  core: '#FDE047', // החשמל: צהוב זוהר
  spark: '#FACC15',
};
const INTRO_MS = 1800; // ה"ראש" רץ מהנהג אל העמדה
const DOTS_EVERY = 18; // פיקסלים בין ניצוצות
const BOLTS_EVERY = 110; // פיקסלים בין ברקים
const SPEED = 60; // פיקסלים לשנייה

// ברק קטן. בסמלים של Google, הכיוון "למעלה" (y שלילי) הוא כיוון הנסיעה.
const BOLT_PATH = 'M 1.5,-7 L -3.5,1 L -0.5,1 L -1.5,7 L 3.5,-1 L 0.5,-1 Z';
const DOT_PATH = 'M -1,0 A 1,1 0 1,0 1,0 A 1,1 0 1,0 -1,0';

function RouteLayer({ path }: { path: LatLng[] }) {
  const map = useMap();

  useEffect(() => {
    if (!map || path.length < 2) return;
    const g = google.maps;

    // המצלמה: כל המסלול בתמונה, עם מקום לכרטיס בתחתית.
    const bounds = new g.LatLngBounds();
    path.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, { top: 60, bottom: 240, left: 40, right: 40 });

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

    // הכבל: קו רחב ושקוף למחצה לכל אורך המסלול.
    const cable = new g.Polyline({
      map,
      path,
      clickable: false,
      strokeColor: CURRENT.base,
      strokeOpacity: 0.35,
      strokeWeight: 12,
      zIndex: 1,
    });

    // החשמל: קו צהוב דק, שבהתחלה "נמתח" מהנהג אל העמדה.
    const core = new g.Polyline({
      map,
      path: reduceMotion ? path : [path[0]],
      clickable: false,
      strokeColor: CURRENT.core,
      strokeOpacity: 0.95,
      strokeWeight: 4,
      zIndex: 2,
    });

    // הזרם: ניצוצות וברקים שזזים לאורך הקו.
    const spark: google.maps.Symbol = {
      path: DOT_PATH,
      scale: 2.2,
      fillColor: '#FFFFFF',
      fillOpacity: 1,
      strokeOpacity: 0,
    };
    const bolt: google.maps.Symbol = {
      path: BOLT_PATH,
      scale: 2.3,
      fillColor: CURRENT.spark,
      fillOpacity: 1,
      strokeColor: CURRENT.base,
      strokeWeight: 1.2,
    };
    const flow = new g.Polyline({
      map,
      path,
      clickable: false,
      strokeOpacity: 0,
      zIndex: 3,
      icons: reduceMotion ? [{ icon: bolt, offset: '50%', repeat: `${BOLTS_EVERY}px` }] : [],
    });

    // הראש הזוהר של הזרם בזמן הפתיחה.
    const head: google.maps.Symbol = {
      path: g.SymbolPath.CIRCLE,
      scale: 7,
      fillColor: '#FFFFFF',
      fillOpacity: 1,
      strokeColor: CURRENT.spark,
      strokeWeight: 4,
    };

    if (reduceMotion) {
      return () => [cable, core, flow].forEach((l) => l.setMap(null));
    }

    // אורכים מצטברים, כדי למתוח את הקו לפי מרחק אמיתי ולא לפי מספר נקודות.
    const cumulative = [0];
    for (let i = 1; i < path.length; i++) {
      cumulative.push(cumulative[i - 1] + Math.hypot(path[i].lat - path[i - 1].lat, path[i].lng - path[i - 1].lng));
    }
    const total = cumulative[cumulative.length - 1] || 1;
    const partial = (fraction: number) => {
      const target = fraction * total;
      let i = 1;
      while (i < path.length - 1 && cumulative[i] < target) i++;
      const segment = cumulative[i] - cumulative[i - 1] || 1;
      const t = Math.min(1, Math.max(0, (target - cumulative[i - 1]) / segment));
      const a = path[i - 1];
      const b = path[i];
      return [...path.slice(0, i), { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t }];
    };

    let frame = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      const elapsed = now - start;
      if (elapsed < INTRO_MS) {
        // פתיחה: הקו הצהוב נמתח, והראש הזוהר רץ בקצה שלו (האטה לקראת הסוף).
        const p = 1 - Math.pow(1 - elapsed / INTRO_MS, 3);
        core.setPath(partial(p));
        core.set('icons', [{ icon: head, offset: '100%' }]);
      } else {
        // אחרי הפתיחה: הזרם ממשיך לזרום בלולאה.
        if (core.get('icons')?.length) {
          core.setPath(path);
          core.set('icons', []);
        }
        const shift = ((elapsed - INTRO_MS) / 1000) * SPEED;
        flow.set('icons', [
          { icon: spark, offset: `${shift % DOTS_EVERY}px`, repeat: `${DOTS_EVERY}px` },
          { icon: bolt, offset: `${shift % BOLTS_EVERY}px`, repeat: `${BOLTS_EVERY}px` },
        ]);
      }
      frame = requestAnimationFrame(tick);
    };
    // מתחילים רק כשהמצלמה סיימה לזוז (או אחרי שנייה, ליתר ביטחון), כדי שהפתיחה לא תיראה מטושטשת.
    const begin = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    const idle = g.event.addListenerOnce(map, 'idle', begin);
    const fallback = setTimeout(begin, 1000);

    return () => {
      idle.remove();
      clearTimeout(fallback);
      cancelAnimationFrame(frame);
      [cable, core, flow].forEach((l) => l.setMap(null));
    };
  }, [map, path]);

  return null;
}

const dot = {
  width: 18,
  height: 18,
  borderRadius: 9,
  backgroundColor: '#2563EB',
  borderWidth: 3,
  borderColor: '#fff',
  boxShadow: '0 0 0 6px rgba(37, 99, 235, 0.25)',
} as const;
