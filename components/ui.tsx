import { SymbolView, SymbolViewProps } from 'expo-symbols';
import { ReactNode, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';

// Design tokens. Use these everywhere instead of raw values.
export const colors = {
  primary: '#10B981',
  primaryDark: '#047857',
  primarySoft: '#ECFDF5',
  accent: '#0EA5E9',
  text: '#0B1220',
  muted: '#667085',
  border: '#EAECF0',
  field: '#F2F4F7',
  bg: '#F7F8FA',
  card: '#FFFFFF',
  error: '#BE123C', // ניגודיות 5.7 על רקע ההודעה (WCAG AA)
  success: '#059669',
  heroFrom: '#064E3B',
};

export const radius = { sm: 10, md: 14, lg: 20, pill: 999 };

export const shadow: ViewStyle = Platform.select({
  web: { boxShadow: '0 1px 2px rgba(16,24,40,0.04), 0 8px 24px rgba(16,24,40,0.06)' } as ViewStyle,
  default: { shadowColor: '#101828', shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, elevation: 3 },
})!;

export type IconName = SymbolViewProps['name'];

// Cross-platform icon: SF Symbols on iOS, Material Symbols on Android/web.
export function Icon({ name, size = 22, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  return <SymbolView name={name} size={size} tintColor={color} />;
}

// Branded top area + card for auth-style forms.
export function FormScreen({
  children,
  title,
  subtitle,
  corner,
}: {
  children: ReactNode;
  title?: string;
  subtitle?: string;
  corner?: ReactNode; // למשל חץ חזרה, בפינה העליונה של הכותרת
}) {
  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={styles.formScroll} keyboardShouldPersistTaps="handled">
        {title ? (
          <View style={styles.hero}>
            {corner ? <View style={styles.heroCorner}>{corner}</View> : null}
            <Text style={styles.heroTitle} accessibilityRole="header">{title}</Text>
            {subtitle ? <Text style={styles.heroSubtitle}>{subtitle}</Text> : null}
          </View>
        ) : null}
        <View style={[styles.card, title ? styles.cardOverlap : null]}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Field({ label, style, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        style={[styles.input, focused && styles.inputFocused, style]}
        placeholderTextColor={colors.muted}
        accessibilityLabel={props.accessibilityLabel ?? label}
        onFocus={(e) => {
          setFocused(true);
          props.onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          props.onBlur?.(e);
        }}
        {...props}
      />
    </View>
  );
}

export function PrimaryButton({
  title,
  onPress,
  loading,
  variant = 'primary',
  icon,
}: {
  title: string;
  onPress: () => void;
  loading?: boolean;
  variant?: 'primary' | 'outline' | 'ghost' | 'danger';
  icon?: IconName;
}) {
  const filled = variant === 'primary' || variant === 'danger';
  const fg = filled ? '#fff' : colors.primaryDark;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={loading}
      style={({ pressed }) => [
        styles.button,
        variant === 'outline' && styles.buttonOutline,
        variant === 'ghost' && styles.buttonGhost,
        variant === 'danger' && { backgroundColor: colors.error },
        { opacity: pressed || loading ? 0.75 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <View style={styles.buttonInner}>
          {icon ? <Icon name={icon} size={18} color={fg} /> : null}
          <Text style={[styles.buttonText, { color: fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function Message({ text, kind = 'error' }: { text: string | null; kind?: 'error' | 'success' }) {
  if (!text) return null;
  const error = kind === 'error';
  return (
    <View style={[styles.message, { backgroundColor: error ? '#FFF1F3' : colors.primarySoft }]}>
      <Text accessibilityLiveRegion="polite" style={{ color: error ? colors.error : colors.success, fontSize: 14 }}>
        {text}
      </Text>
    </View>
  );
}

export function Chip({ label, active, onPress, icon }: { label: string; active: boolean; onPress: () => void; icon?: IconName }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}>
      {icon ? <Icon name={icon} size={16} color={active ? '#fff' : colors.text} /> : null}
      <Text style={[styles.chipText, active && { color: '#fff' }]}>{label}</Text>
    </Pressable>
  );
}

// Tappable settings-style row with icon and chevron.
export function ListRow({ icon, label, onPress, danger }: { icon: IconName; label: string; onPress: () => void; danger?: boolean }) {
  const color = danger ? colors.error : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.field }]}>
      <View style={[styles.rowIcon, danger && { backgroundColor: '#FFF1F3' }]}>
        <Icon name={icon} size={18} color={danger ? colors.error : colors.primaryDark} />
      </View>
      <Text style={[styles.rowLabel, { color }]}>{label}</Text>
      {danger ? null : <Icon name={{ ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' }} size={18} color="#98A2B3" />}
    </Pressable>
  );
}

// מקום שמור לתוכן שעוד נטען: מלבן אפור שמהבהב בעדינות, במקום מסך ריק.
export function Skeleton({ width = '100%', height = 16, radius: r = 8, style }: { width?: number | `${number}%`; height?: number; radius?: number; style?: ViewStyle }) {
  const pulse = useRef(new Animated.Value(0.5)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulse, { toValue: 0.5, duration: 700, useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <Animated.View
      accessibilityLabel="טוען"
      style={[{ width, height, borderRadius: r, backgroundColor: colors.border, opacity: pulse }, style]}
    />
  );
}

export function EmptyState({ icon, title, text }: { icon: IconName; title: string; text: string }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Icon name={icon} size={32} color={colors.primaryDark} />
      </View>
      <Text style={styles.emptyTitle} accessibilityRole="header">{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.bg },
  formScroll: { flexGrow: 1, paddingBottom: 32 },
  hero: {
    backgroundColor: colors.heroFrom,
    paddingTop: 72,
    paddingBottom: 100,
    paddingHorizontal: 24,
    borderBottomLeftRadius: 32,
    borderBottomRightRadius: 32,
    alignItems: 'center',
    gap: 6,
  },
  // באתר start מתפרש כשמאל, ולכן שם ימין מפורש. בטלפון start הוא ימין ב-RTL.
  heroCorner: { position: 'absolute', top: 16, ...Platform.select({ web: { right: 12 }, default: { start: 12 } }) },
  heroTitle: { color: '#fff', fontSize: 28, fontWeight: '800', letterSpacing: -0.5, textAlign: 'center' },
  heroSubtitle: { color: '#A7F3D0', fontSize: 15, textAlign: 'center' },
  card: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: 24,
    gap: 16,
    marginTop: 24,
    ...shadow,
  },
  cardOverlap: { marginTop: -44, width: '92%' },
  title: { fontSize: 24, fontWeight: '800', color: colors.text, textAlign: 'center', letterSpacing: -0.4 },
  subtitle: { fontSize: 15, color: colors.muted, textAlign: 'center' },
  field: { gap: 6 },
  label: { fontSize: 13, fontWeight: '600', color: '#344054' },
  input: {
    backgroundColor: colors.field,
    borderWidth: 1.5,
    borderColor: 'transparent',
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    color: colors.text,
  },
  inputFocused: { borderColor: colors.primary, backgroundColor: '#fff' },
  button: {
    // ירוק כהה: טקסט לבן עליו בניגודיות 5.5 (הירוק הבהיר היה 2.5)
    backgroundColor: colors.primaryDark,
    borderRadius: radius.md,
    minHeight: 52,
    paddingHorizontal: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonOutline: { backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.border },
  buttonGhost: { backgroundColor: colors.primarySoft },
  buttonInner: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  buttonText: { fontSize: 16, fontWeight: '700' },
  message: { borderRadius: radius.sm, paddingVertical: 10, paddingHorizontal: 12 },
  link: { color: colors.primaryDark, textAlign: 'center', fontSize: 15, fontWeight: '600' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: 16,
    paddingVertical: 9,
  },
  chipActive: { backgroundColor: colors.text, borderColor: colors.text },
  chipText: { color: colors.text, fontWeight: '600', fontSize: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16 },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLabel: { flex: 1, fontSize: 16, fontWeight: '500' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  emptyIcon: {
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: colors.text },
  emptyText: { fontSize: 15, color: colors.muted, textAlign: 'center', maxWidth: 300 },
});
