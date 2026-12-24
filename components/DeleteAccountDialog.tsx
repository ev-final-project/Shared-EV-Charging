// חלון אישור למחיקת החשבון (US-119). מסביר מה יימחק ומבקש להקליד "מחיקה" כדי למנוע מחיקה בטעות.
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { useBusy } from '@/components/BusyOverlay';
import { Field, Message, PrimaryButton, colors, radius, shadow } from '@/components/ui';
import { deleteMyAccount } from '@/lib/account';

const CONFIRM_WORD = 'מחיקה';

export function DeleteAccountDialog({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const [typed, setTyped] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const busy = useBusy();

  const close = () => {
    if (deleting) return;
    setTyped('');
    setError(null);
    onClose();
  };

  async function confirm() {
    if (typed.trim() !== CONFIRM_WORD) return setError(`הקלידו "${CONFIRM_WORD}" כדי לאשר.`);
    setError(null);
    setDeleting(true);
    try {
      // אחרי ההתנתקות האפליקציה עוברת לבד למסך ההתחברות.
      await busy.run(deleteMyAccount, 'מוחקים את החשבון…');
    } catch (e) {
      setError((e as Error).message);
      setDeleting(false);
    }
  }

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <Pressable accessibilityLabel="סגירה" onPress={close} style={s.backdrop} />
      <View pointerEvents="box-none" style={s.wrap}>
        <View style={s.card} accessibilityViewIsModal>
          <Text style={s.title} accessibilityRole="header">
            מחיקת החשבון
          </Text>
          <Text style={s.text}>הפעולה סופית ואי אפשר לבטל אותה. יימחקו:</Text>
          <View style={{ gap: 4 }}>
            {['הפרופיל והתמונה שלך', 'העמדות שפרסמת, כולל תמונות ומיקום', 'בקשות האימות והמסמכים שהעלית', 'כל העדכונים שלך'].map((line) => (
              <Text key={line} style={s.text}>
                • {line}
              </Text>
            ))}
          </View>
          <Field
            label={`כדי לאשר, הקלידו "${CONFIRM_WORD}"`}
            value={typed}
            onChangeText={setTyped}
            autoCapitalize="none"
            editable={!deleting}
          />
          <Message text={error} />
          <Pressable
            accessibilityRole="button"
            onPress={confirm}
            disabled={deleting}
            style={({ pressed }) => [s.danger, (pressed || deleting) && { opacity: 0.75 }]}>
            <Text style={s.dangerText}>{deleting ? 'מוחקים…' : 'מחיקת החשבון לצמיתות'}</Text>
          </Pressable>
          {deleting ? null : <PrimaryButton title="ביטול" variant="outline" onPress={close} />}
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(16,24,40,0.35)' },
  wrap: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  card: { width: '100%', maxWidth: 420, backgroundColor: colors.card, borderRadius: radius.lg, padding: 20, gap: 12, ...shadow },
  title: { fontSize: 20, fontWeight: '800', color: colors.error },
  text: { fontSize: 15, color: colors.text, lineHeight: 22 },
  danger: {
    backgroundColor: colors.error,
    borderRadius: radius.md,
    minHeight: 52,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
