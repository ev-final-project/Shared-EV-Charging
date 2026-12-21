// פס במסך הראשי כשיש לי בקשת טעינה פעילה: איפה היא עומדת (ומקום בתור), ולחיצה פותחת את הפרטים.
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, colors, radius, shadow } from '@/components/ui';
import {
  ChargeRequest,
  STATUS_LABEL,
  myActiveRequest,
  myQueuePosition,
  subscribeToRequests,
} from '@/lib/charging/requests';
import { refreshEta } from '@/lib/charging/etaRefresh';

export function ActiveRequestBanner({ onChange }: { onChange?: () => void }) {
  const [request, setRequest] = useState<ChargeRequest | null>(null);
  const [position, setPosition] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await myActiveRequest();
      setRequest(r);
      setPosition(r?.status === 'waiting' ? await myQueuePosition(r.id) : null);
      refreshEta(r);
    } catch {
      setRequest(null);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  // שינוי בבקשה שלי (אישור, דחייה...) מתעדכן מיד. המקום בתור מתרענן גם כל 20 שניות.
  useEffect(() => {
    const stop = subscribeToRequests(() => {
      load();
      onChange?.();
    });
    const timer = setInterval(load, 20000);
    return () => {
      stop();
      clearInterval(timer);
    };
  }, [load, onChange]);

  if (!request) return null;
  const urgent = request.status === 'approved' || request.status === 'confirmed';
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`הבקשה שלך: ${STATUS_LABEL[request.status]}. פתיחת הפרטים`}
      onPress={() => router.push({ pathname: '/profile/request', params: { id: request.id } })}
      style={({ pressed }) => [s.banner, urgent && s.urgent, pressed && { opacity: 0.85 }]}>
      <Icon
        name={{ ios: 'bolt.circle.fill', android: 'electric_bolt', web: 'electric_bolt' }}
        size={22}
        color={urgent ? '#fff' : colors.primaryDark}
      />
      <View style={{ flex: 1 }}>
        <Text style={[s.title, urgent && { color: '#fff' }]} numberOfLines={1}>
          {request.station?.name ?? 'הבקשה שלך'}
        </Text>
        <Text style={[s.text, urgent && { color: '#fff' }]}>
          {STATUS_LABEL[request.status]}
          {position ? ` · מקום ${position} בתור` : ''}
        </Text>
      </View>
      <Icon name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }} size={18} color={urgent ? '#fff' : colors.muted} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 12,
    marginBottom: 10,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.primarySoft,
    ...shadow,
  },
  urgent: { backgroundColor: colors.primaryDark, borderColor: colors.primaryDark },
  title: { fontSize: 15, fontWeight: '800', color: colors.text },
  text: { fontSize: 13, color: colors.muted, fontWeight: '600' },
});
