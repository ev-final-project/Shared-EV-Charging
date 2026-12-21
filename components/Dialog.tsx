// חלון קופץ אחיד: רקע כהה (לחיצה עליו סוגרת), כרטיס במרכז, כותרת ותוכן.
import { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { colors, radius, shadow } from '@/components/ui';

export function Dialog({
  visible,
  title,
  onClose,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable accessibilityLabel="סגירה" onPress={onClose} style={s.backdrop} />
      <View pointerEvents="box-none" style={s.wrap}>
        <View style={s.card} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={{ gap: 12 }} keyboardShouldPersistTaps="handled">
            <Text style={s.title} accessibilityRole="header">
              {title}
            </Text>
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export const dialogStyles = StyleSheet.create({
  text: { fontSize: 15, color: colors.text, lineHeight: 22 },
  muted: { fontSize: 14, color: colors.muted, lineHeight: 20 },
});

const s = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(16,24,40,0.35)' },
  wrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  card: { width: '100%', maxWidth: 440, maxHeight: '90%', backgroundColor: colors.card, borderRadius: radius.lg, padding: 20, ...shadow },
  title: { fontSize: 20, fontWeight: '800', color: colors.text },
});
