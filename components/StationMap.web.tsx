// מפת העמדות של הנהג (Google Maps, באתר): המיקום שלי, וסמן לכל עמדה בצבע לפי מרחק (US-22, US-113).
// לחיצה על סמן בוחרת עמדה; לחיצה על המפה מבטלת את הבחירה.
import { APIProvider, AdvancedMarker, Map, Pin, useMap } from '@vis.gl/react-google-maps';
import { useEffect } from 'react';
import { View } from 'react-native';

import { EmptyState } from '@/components/ui';
import { distanceBand } from '@/lib/distance';
import { GOOGLE_MAPS_KEY, GOOGLE_MAP_ID, hasGoogleMaps } from '@/lib/maps/google';
import { PublicStation } from '@/lib/publicStations';

export type StationMapProps = {
  me: { lat: number; lng: number };
  stations: PublicStation[];
  selectedId: number | null;
  onSelect: (id: number | null) => void;
};

export function StationMap({ me, stations, selectedId, onSelect }: StationMapProps) {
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
        {stations.map((s) => {
          const band = distanceBand(s.distance_km);
          const isSelected = s.id === selectedId;
          return (
            <AdvancedMarker
              key={s.id}
              position={{ lat: s.lat, lng: s.lng }}
              title={`${s.name}, ${s.distance_km.toFixed(1)} ק״מ`}
              zIndex={isSelected ? 999 : undefined}
              onClick={() => onSelect(s.id)}>
              <Pin background={band.color} borderColor="#fff" glyphColor="#fff" scale={isSelected ? 1.35 : 1} />
            </AdvancedMarker>
          );
        })}
        <FollowSelection target={selected} />
      </Map>
    </APIProvider>
  );
}

// מזיז את המפה אל העמדה שנבחרה.
function FollowSelection({ target }: { target: PublicStation | null }) {
  const map = useMap();
  useEffect(() => {
    if (map && target) map.panTo({ lat: target.lat, lng: target.lng });
  }, [map, target]);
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
