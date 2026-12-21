/// <reference types="google.maps" />
// מפת העמדות (Google Maps, באתר): המיקום שלי, וסמן לכל עמדה (US-22, US-113). משמשת את הנהג ואת "העמדות שלי".
// המפה "שלנו": רק הכבישים והשטח בצבעים רכים, בלי עסקים, תחבורה ציבורית, אייקונים וכפתורים של Google.
// לכן אין Map ID (עיצוב JSON לא עובד איתו), והסמנים הם HTML משלנו (HtmlMarker) ולא AdvancedMarker.
// לחיצה על סמן בוחרת עמדה; לחיצה על המפה מבטלת את הבחירה.
// כשיש מסלול: זרם חשמלי זורם לאורך הכביש מהנהג אל העמדה (RouteLayer).
import { APIProvider, Map, useMap } from '@vis.gl/react-google-maps';
import { ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { View } from 'react-native';

import { EmptyState, Icon } from '@/components/ui';
import { GOOGLE_MAPS_KEY, hasGoogleMaps } from '@/lib/maps/google';
import { LatLng } from '@/lib/maps/route';

// סמן על המפה. public: עמדה ציבורית (ברק). private: עמדה פרטית של מארח (בית). locked: סגורה או תפוסה (אפור).
export type MapMarker = {
  key: string;
  lat: number;
  lng: number;
  color: string;
  kind: 'public' | 'private';
  locked?: boolean;
  label: string;
};

export type StationMapProps = {
  me?: { lat: number; lng: number } | null;
  markers: MapMarker[];
  selectedKey: string | null;
  onSelect: (key: string | null) => void;
  // המסלול לעמדה שנבחרה, אם ביקשו ניווט.
  routePath?: LatLng[] | null;
  // כמה פיקסלים בתחתית המפה מוסתרים מתחת לכרטיס, כדי שהמסלול לא ייפול מתחתיו.
  bottomInset?: number;
  // בלי "me": המפה מתמקדת בכל הסמנים.
  fitMarkers?: boolean;
};

// העיצוב: מפה שקטה, רק גוף המפה. אין עסקים, אין תחנות, אין אייקונים; שמות רחובות חלשים לצורך התמצאות.
const QUIET_STYLE: google.maps.MapTypeStyle[] = [
  { featureType: 'poi', stylers: [{ visibility: 'off' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: '#DCEFE3' }] },
  { featureType: 'transit', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative', elementType: 'geometry', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.land_parcel', stylers: [{ visibility: 'off' }] },
  { featureType: 'administrative.neighborhood', stylers: [{ visibility: 'off' }] },
  { featureType: 'landscape', elementType: 'geometry', stylers: [{ color: '#F3F5F4' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#CFE3EC' }] },
  { featureType: 'water', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road.highway', elementType: 'geometry', stylers: [{ color: '#E4E9E7' }] },
  { featureType: 'road', elementType: 'labels.text.fill', stylers: [{ color: '#98A2B3' }] },
  { featureType: 'road', elementType: 'labels.text.stroke', stylers: [{ color: '#FFFFFF' }] },
  { featureType: 'road.local', elementType: 'labels', stylers: [{ visibility: 'off' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#667085' }] },
];

const LOCKED_COLOR = '#98A2B3';

export function StationMap({ me, markers, selectedKey, onSelect, routePath, bottomInset = 0, fitMarkers }: StationMapProps) {
  if (!hasGoogleMaps) {
    return (
      <EmptyState
        icon={{ ios: 'map', android: 'map', web: 'map' }}
        title="המפה עוד לא מחוברת"
        text="חסר מפתח Google Maps. בינתיים אפשר לעבור לרשימה."
      />
    );
  }

  const selected = markers.find((m) => m.key === selectedKey) ?? null;
  const center = me ?? markers[0] ?? BEER_SHEVA;
  return (
    <APIProvider apiKey={GOOGLE_MAPS_KEY} language="he" region="IL">
      <Map
        style={{ width: '100%', height: '100%' }}
        styles={QUIET_STYLE}
        defaultCenter={{ lat: center.lat, lng: center.lng }}
        defaultZoom={13}
        gestureHandling="greedy"
        disableDefaultUI
        keyboardShortcuts={false}
        clickableIcons={false}
        onClick={() => onSelect(null)}>
        {me ? (
          <HtmlMarker position={me} zIndex={1000} anchor="center">
            <View style={dot} accessibilityLabel="המיקום שלך" />
          </HtmlMarker>
        ) : null}
        {(routePath ? markers.filter((m) => m.key === selectedKey) : markers).map((m) => (
          <HtmlMarker key={m.key} position={{ lat: m.lat, lng: m.lng }} zIndex={m.key === selectedKey ? 999 : m.kind === 'private' ? 2 : 1} onClick={() => onSelect(m.key)}>
            <StationPin color={m.locked ? LOCKED_COLOR : m.color} kind={m.kind} selected={m.key === selectedKey} label={m.label} />
          </HtmlMarker>
        ))}
        {routePath ? <RouteLayer path={routePath} bottomInset={bottomInset} /> : <FollowSelection target={selected} />}
        {fitMarkers ? <FitMarkers markers={markers} /> : null}
      </Map>
    </APIProvider>
  );
}

const BEER_SHEVA = { lat: 31.252, lng: 34.791 };

// הסמן של עמדה: עיגול בצבע (טווח מרחק, או אפור כשנעולה) עם ברק או בית, וחוד קטן שמצביע על המקום.
function StationPin({ color, kind, selected, label }: { color: string; kind: 'public' | 'private'; selected: boolean; label: string }) {
  const size = selected ? 40 : 32;
  const icon =
    kind === 'private'
      ? ({ ios: 'house.fill', android: 'home', web: 'home' } as const)
      : ({ ios: 'bolt.fill', android: 'bolt', web: 'bolt' } as const);
  return (
    <View accessibilityRole="button" accessibilityLabel={label} style={{ alignItems: 'center', cursor: 'pointer' }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: kind === 'private' ? 10 : size / 2,
          backgroundColor: color,
          borderWidth: 3,
          borderColor: '#fff',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: selected ? '0 4px 14px rgba(16,24,40,0.35)' : '0 2px 6px rgba(16,24,40,0.25)',
        }}>
        <Icon name={icon} size={selected ? 20 : 16} color="#fff" />
      </View>
      <View
        style={{
          width: 0,
          height: 0,
          marginTop: -2,
          borderLeftWidth: 6,
          borderRightWidth: 6,
          borderTopWidth: 8,
          borderLeftColor: 'transparent',
          borderRightColor: 'transparent',
          borderTopColor: '#fff',
        }}
      />
    </View>
  );
}

// מתמקד פעם אחת בכל הסמנים (למשל "העמדות שלי").
function FitMarkers({ markers }: { markers: MapMarker[] }) {
  const map = useMap();
  const done = useRef(false);
  useEffect(() => {
    if (!map || done.current || !markers.length) return;
    done.current = true;
    if (markers.length === 1) {
      map.setCenter({ lat: markers[0].lat, lng: markers[0].lng });
      map.setZoom(15);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    markers.forEach((m) => bounds.extend({ lat: m.lat, lng: m.lng }));
    map.fitBounds(bounds, 60);
  }, [map, markers]);
  return null;
}

// סמן HTML משלנו על המפה (OverlayView), כדי שלא נצטרך Map ID.
// anchor="bottom": הנקודה היא תחתית הסמן (חוד הסיכה). "center": מרכז הסמן (המיקום שלי).
function HtmlMarker({
  position,
  zIndex,
  anchor = 'bottom',
  onClick,
  children,
}: {
  position: LatLng;
  zIndex?: number;
  anchor?: 'bottom' | 'center';
  onClick?: () => void;
  children: ReactNode;
}) {
  const map = useMap();
  const [container] = useState(() => {
    const el = document.createElement('div');
    el.style.position = 'absolute';
    return el;
  });
  const overlay = useRef<google.maps.OverlayView | null>(null);
  const pos = useRef(position);
  pos.current = position;

  useEffect(() => {
    if (!map) return;
    const g = google.maps;
    g.OverlayView.preventMapHitsAndGesturesFrom(container);
    const o = new g.OverlayView();
    o.onAdd = () => o.getPanes()?.overlayMouseTarget.appendChild(container);
    o.draw = () => {
      const p = o.getProjection()?.fromLatLngToDivPixel(new g.LatLng(pos.current));
      if (!p) return;
      container.style.left = `${p.x}px`;
      container.style.top = `${p.y}px`;
    };
    o.onRemove = () => container.remove();
    o.setMap(map);
    overlay.current = o;
    return () => {
      o.setMap(null);
      overlay.current = null;
    };
  }, [map, container]);

  useEffect(() => {
    overlay.current?.draw();
  }, [position.lat, position.lng]);

  useEffect(() => {
    container.style.transform = anchor === 'bottom' ? 'translate(-50%, -100%)' : 'translate(-50%, -50%)';
    container.style.zIndex = String(zIndex ?? 0);
  }, [container, anchor, zIndex]);

  useEffect(() => {
    if (!onClick) return;
    const handler = (e: MouseEvent) => {
      e.stopPropagation();
      onClick();
    };
    container.addEventListener('click', handler);
    return () => container.removeEventListener('click', handler);
  }, [container, onClick]);

  return createPortal(children, container);
}

// מזיז את המפה אל העמדה שנבחרה.
function FollowSelection({ target }: { target: MapMarker | null }) {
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

function RouteLayer({ path, bottomInset }: { path: LatLng[]; bottomInset: number }) {
  const map = useMap();

  useEffect(() => {
    if (!map || path.length < 2) return;
    const g = google.maps;

    // המצלמה: כל המסלול בתמונה, עם מקום לכרטיס בתחתית.
    const bounds = new g.LatLngBounds();
    path.forEach((p) => bounds.extend(p));
    map.fitBounds(bounds, { top: 50, bottom: bottomInset + 40, left: 40, right: 40 });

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
  }, [map, path, bottomInset]);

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
