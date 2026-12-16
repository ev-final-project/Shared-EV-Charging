// רשימת הבקשות שמחכות לאדמין, מהישנה לחדשה (US-100, US-101).
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, Text } from 'react-native';

import { EmptyState, Message, colors, radius, shadow } from '@/components/ui';
import { KIND_LABEL, VerificationRequest, listPendingRequests } from '@/lib/admin/requests';

export default function AdminRequestsScreen() {
  const [requests, setRequests] = useState<VerificationRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  // נטען מחדש גם בחזרה ממסך הפרטים.
  useFocusEffect(
    useCallback(() => {
      setError(null);
      listPendingRequests()
        .then(setRequests)
        .catch(() => setError('לא הצלחנו לטעון את הבקשות. נסו שוב.'));
    }, []),
  );

  return (
    <FlatList
      style={{ backgroundColor: colors.bg }}
      contentContainerStyle={s.list}
      data={requests ?? []}
      keyExtractor={(r) => r.id}
      ListHeaderComponent={<Message text={error} />}
      ListEmptyComponent={
        error ? undefined : requests === null ? (
          <ActivityIndicator color={colors.primary} style={{ marginTop: 48 }} />
        ) : (
          <EmptyState
            icon={{ ios: 'checkmark.seal', android: 'verified_user', web: 'verified_user' }}
            title="אין בקשות ממתינות"
            text="בקשות חדשות לאימות יופיעו כאן."
          />
        )
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push({ pathname: '/admin/request-details', params: { id: item.id } })}
          style={({ pressed }) => [s.card, pressed && { opacity: 0.7 }]}>
          <Text style={s.name}>{item.profiles.full_name}</Text>
          <Text style={s.muted}>{KIND_LABEL[item.kind]}</Text>
          <Text style={s.muted}>הוגש: {new Date(item.created_at).toLocaleString('he-IL')}</Text>
        </Pressable>
      )}
    />
  );
}

const s = StyleSheet.create({
  list: { padding: 20, gap: 12, flexGrow: 1, maxWidth: 640, width: '100%', alignSelf: 'center' },
  card: { backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, gap: 4, ...shadow },
  name: { fontSize: 17, fontWeight: '700', color: colors.text },
  muted: { fontSize: 14, color: colors.muted },
});
