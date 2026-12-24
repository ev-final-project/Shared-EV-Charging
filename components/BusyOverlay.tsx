// מסך המתנה אחיד לפעולות שמחכות לשרת (התנתקות, שמירה, אישור, מחיקה...):
// טשטוש של המסך וברק חשמלי שפועם במרכז. מופיע רק אם הפעולה לוקחת יותר מרגע, כדי שפעולה מהירה לא תהבהב.
// לא מחליף את המפה ולא משנה אותה: חלון זמני מעל הכל (גם מעל חלונות אחרים), רק בזמן הפעולה.
import { ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, Platform, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { Icon, colors, radius, shadow } from '@/components/ui';

const SHOW_AFTER_MS = 250;

type Run = <T>(fn: () => Promise<T>, label?: string) => Promise<T>;

const BusyContext = createContext<{ run: Run; show: (label?: string) => () => void } | null>(null);

// run(fn): מציג את המסך עד שהפעולה מסתיימת. show(): פותח ידנית ומחזיר פונקציה שסוגרת.
export function useBusy() {
  const ctx = useContext(BusyContext);
  if (!ctx) throw new Error('useBusy outside BusyProvider');
  return ctx;
}

export function BusyProvider({ children }: { children: ReactNode }) {
  const [count, setCount] = useState(0);
  const [label, setLabel] = useState<string | undefined>();
  const [visible, setVisible] = useState(false);

  const show = useCallback((text?: string) => {
    setLabel(text);
    setCount((c) => c + 1);
    let closed = false;
    return () => {
      if (closed) return;
      closed = true;
      setCount((c) => Math.max(0, c - 1));
    };
  }, []);

  const run = useCallback<Run>(
    async (fn, text) => {
      const close = show(text);
      try {
        return await fn();
      } finally {
        close();
      }
    },
    [show],
  );

  const busy = count > 0;
  useEffect(() => {
    if (!busy) {
      setVisible(false);
      return;
    }
    const t = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
    return () => clearTimeout(t);
  }, [busy]);

  const value = useMemo(() => ({ run, show }), [run, show]);
  return (
    <BusyContext.Provider value={value}>
      {children}
      {/* Modal: נפתח מעל כל חלון אחר שפתוח (למשל אישור מחיקה) */}
      <Modal visible={visible && busy} transparent animationType="fade" statusBarTranslucent onRequestClose={() => {}}>
        <Overlay label={label} />
      </Modal>
    </BusyContext.Provider>
  );
}

const blur: ViewStyle = Platform.select({
  web: { backdropFilter: 'blur(6px)', WebkitBackdropFilter: 'blur(6px)', backgroundColor: 'rgba(247,248,250,0.55)' } as ViewStyle,
  default: { backgroundColor: 'rgba(247,248,250,0.85)' },
})!;

function Overlay({ label }: { label?: string }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 450, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(pulse, { toValue: 0, duration: 450, easing: Easing.in(Easing.quad), useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1.12] });
  const opacity = pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  return (
    <View style={[StyleSheet.absoluteFill, s.backdrop, blur]} accessibilityViewIsModal accessibilityLiveRegion="polite" accessibilityLabel={label ?? 'רגע, טוען'}>
      <View style={s.card}>
        <Animated.View style={[s.ring, { transform: [{ scale }], opacity }]}>
          <Icon name={{ ios: 'bolt.fill', android: 'bolt', web: 'bolt' }} size={34} color="#fff" />
        </Animated.View>
        <Text style={s.text}>{label ?? 'רגע…'}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  backdrop: { alignItems: 'center', justifyContent: 'center' },
  card: { alignItems: 'center', gap: 12, paddingHorizontal: 28, paddingVertical: 22, borderRadius: radius.lg, backgroundColor: colors.card, ...shadow },
  ring: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  text: { fontSize: 15, fontWeight: '700', color: colors.text },
});
