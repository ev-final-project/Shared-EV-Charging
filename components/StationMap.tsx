// מפת העמדות בטלפון: עוד לא קיימת (צריך ספריית מפה ל-native). המסך מציג במקומה את הרשימה.
import { EmptyState } from '@/components/ui';

import type { MapMarker, StationMapProps } from './StationMap.web';

export type { MapMarker, StationMapProps };

export function StationMap(_props: StationMapProps) {
  return (
    <EmptyState
      icon={{ ios: 'map', android: 'map', web: 'map' }}
      title="המפה זמינה כרגע רק באתר"
      text="בטלפון עברו לרשימה."
    />
  );
}
