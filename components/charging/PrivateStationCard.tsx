// כרטיס של עמדה פרטית (של מארח) במסך הראשי: אזור בלבד (לא כתובת), מצב, מחיר, ו"בקשה לטעון".
import { Pressable, Text, View } from 'react-native';

import { findStyles } from '@/components/stations/StationCards';
import { Icon, colors } from '@/components/ui';
import { PrivateStation, canRequest, lockReason } from '@/lib/charging/requests';
import { distanceBand } from '@/lib/distance';
import { CONNECTORS, Connector } from '@/lib/stations/stations';

export function PrivateStationCard({ station: s, onRequest }: { station: PrivateStation; onRequest: () => void }) {
  const band = distanceBand(s.distance_km);
  const reason = lockReason(s);
  const ok = canRequest(s);
  return (
    <View style={[findStyles.card, { borderStartWidth: 4, borderStartColor: ok ? band.color : '#98A2B3' }]}>
      <View style={findStyles.cardTop}>
        <View style={[findStyles.bolt, { backgroundColor: ok ? colors.primaryDark : '#98A2B3', borderRadius: 12 }]}>
          <Icon name={{ ios: 'house.fill', android: 'home', web: 'home' }} size={20} color="#fff" />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={findStyles.cardTitle} numberOfLines={2}>
            {s.name}
          </Text>
          <Text style={findStyles.muted}>עמדה פרטית · {s.area}</Text>
        </View>
        <View style={[findStyles.distance, { backgroundColor: band.soft }]}>
          <Text style={[findStyles.distanceText, { color: band.color }]}>~{s.distance_km.toFixed(1)} ק״מ</Text>
        </View>
      </View>
      <View style={findStyles.badges}>
        <View style={[findStyles.badge, !ok && { backgroundColor: '#F2F4F7' }]}>
          <Text style={[findStyles.badgeText, !ok && { color: '#475467' }]}>{reason ?? (s.is_busy ? 'תפוסה עכשיו, אפשר להיכנס לתור' : 'פנויה עכשיו')}</Text>
        </View>
        <View style={findStyles.badge}>
          <Text style={findStyles.badgeText}>
            {CONNECTORS[s.connector_type as Connector] ?? s.connector_type} · {s.power_kw} קילוואט
          </Text>
        </View>
        <Text style={[findStyles.muted, { marginStart: 'auto' }]}>{s.price_per_hour} ש״ח לשעה</Text>
      </View>
      {s.mine ? null : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`בקשה לטעון ב${s.name}`}
          accessibilityState={{ disabled: !ok }}
          disabled={!ok}
          onPress={onRequest}
          style={({ pressed }) => [findStyles.routeBtn, !ok && { backgroundColor: '#D0D5DD' }, pressed && { opacity: 0.8 }]}>
          <Icon name={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }} size={18} color="#fff" />
          <Text style={findStyles.routeBtnText}>{ok ? (s.is_busy ? 'כניסה לתור' : 'בקשה לטעון') : reason}</Text>
        </Pressable>
      )}
    </View>
  );
}
