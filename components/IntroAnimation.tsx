// הנפשת פתיחה, לתצוגה בלבד: רכב נוסע אל עמדת טעינה, הכבל מתחבר והסוללה מתמלאת, ואז המסך נעלם.
// מוצגת פעם אחת בכל פתיחה של האפליקציה, מעל המסכים שנטענים מתחתיה. נגיעה מדלגת עליה.
// מי שביקש בהגדרות המכשיר פחות תנועה (reduce motion) לא רואה אותה בכלל.
//
// כל המיקומים נמדדים ממרכז הבמה ומוזזים ב-translateX, ולא ב-left/right: כך הציור זהה בכיוון ימין לשמאל,
// גם באתר וגם בטלפון (שם left/right מתהפכים ב-RTL).
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';

import { colors } from '@/components/ui';
import { PULL_REFRESH_FLAG } from '@/components/WebGestures';

// ריענון במשיכה טוען את הדף מחדש: אז לא מציגים שוב את ההנפשה.
function refreshedByPull() {
  if (Platform.OS !== 'web' || typeof sessionStorage === 'undefined') return false;
  try {
    const hit = sessionStorage.getItem(PULL_REFRESH_FLAG) !== null;
    sessionStorage.removeItem(PULL_REFRESH_FLAG);
    return hit;
  } catch {
    return false;
  }
}

let shownThisLaunch = refreshedByPull();

const native = Platform.OS !== 'web';
const DRIVE_MS = 1100;
const PLUG_MS = 250;
const CHARGE_MS = 1200;
const HOLD_MS = 250;
const FADE_MS = 400;

const CAR_STOP_X = 24; // מרכז הרכב כשהוא עוצר ליד העמדה
const CAR_START_X = 300; // מחוץ למסך מימין: נוסע שמאלה, קדימה בכיוון הקריאה
const BATTERY_W = 84;
const FILL_W = BATTERY_W - 12; // בלי המסגרת והריווח
const POST_X = -112; // מרכז העמדה
const CABLE_FROM = POST_X + 7; // קצה השקע
const CABLE_TO = CAR_STOP_X - 62; // קדמת הרכב

// חלק בציור: x ו-y ממרכז הבמה (y מלמעלה).
function Part({ x, y, w, h, style }: { x: number; y: number; w: number; h: number; style?: ViewStyle | ViewStyle[] }) {
  return (
    <View pointerEvents="none" style={[s.row, { top: y }]}>
      <View style={[{ width: w, height: h, transform: [{ translateX: x }] }, style]} />
    </View>
  );
}

export function IntroAnimation() {
  const [show, setShow] = useState(!shownThisLaunch);
  const drive = useRef(new Animated.Value(0)).current;
  const plug = useRef(new Animated.Value(0)).current;
  const charge = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;
  const done = useRef(false);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    Animated.timing(fade, { toValue: 0, duration: FADE_MS, easing: Easing.out(Easing.quad), useNativeDriver: native }).start(() => setShow(false));
  };

  useEffect(() => {
    if (!show) return;
    shownThisLaunch = true;
    let anim: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .catch(() => false)
      .then((reduce) => {
        if (cancelled) return;
        if (reduce) {
          setShow(false);
          return;
        }
        anim = Animated.sequence([
          Animated.timing(drive, { toValue: 1, duration: DRIVE_MS, easing: Easing.out(Easing.cubic), useNativeDriver: native }),
          Animated.timing(plug, { toValue: 1, duration: PLUG_MS, useNativeDriver: native }),
          Animated.timing(charge, { toValue: 1, duration: CHARGE_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: native }),
          Animated.delay(HOLD_MS),
        ]);
        anim.start(({ finished }) => finished && finish());
      });
    return () => {
      cancelled = true;
      anim?.stop();
    };
    // פעם אחת בלבד, בהופעה הראשונה
  }, []);

  if (!show) return null;

  const carX = drive.interpolate({ inputRange: [0, 1], outputRange: [CAR_START_X, CAR_STOP_X] });
  // הגלגלים מסתובבים נגד כיוון השעון (נוסעים שמאלה) ונעצרים עם הרכב
  const spin = drive.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-1080deg'] });
  // הרכב "שוקע" מעט כשהוא בולם
  const bounce = drive.interpolate({ inputRange: [0, 0.85, 0.93, 1], outputRange: [0, 0, 2, 0] });
  const fill = charge.interpolate({ inputRange: [0, 1], outputRange: [0.02, 1] });
  const glow = charge.interpolate({ inputRange: [0, 0.25, 0.5, 0.75, 1], outputRange: [0.35, 1, 0.45, 1, 0.6] });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, s.screen, { opacity: fade }]}>
      <Pressable
        style={s.press}
        onPress={finish}
        accessibilityRole="button"
        accessibilityLabel="Shared EV Charging. נגיעה לדילוג"
      >
        <View style={s.stage}>
          {/* כביש */}
          <Part x={0} y={144} w={360} h={3} style={s.road} />
          {[-150, -100, -50, 0, 50, 100, 150].map((x) => (
            <Part key={x} x={x} y={156} w={22} h={3} style={s.dash} />
          ))}

          {/* עמדת הטעינה, משמאל */}
          <Part x={POST_X} y={64} w={36} h={80} style={s.post} />
          <Part x={POST_X} y={48} w={44} h={18} style={s.postTop} />
          <Animated.View pointerEvents="none" style={[s.row, { top: 76, opacity: glow }]}>
            <View style={[s.screenLight, { transform: [{ translateX: POST_X }] }]} />
          </Animated.View>
          <Part x={POST_X} y={116} w={14} h={14} style={s.socket} />

          {/* הכבל: מהעמדה אל קדמת הרכב */}
          <Animated.View pointerEvents="none" style={[s.row, { top: 121, opacity: plug }]}>
            <View style={[s.cable, { width: CABLE_TO - CABLE_FROM, transform: [{ translateX: (CABLE_FROM + CABLE_TO) / 2 }] }]} />
          </Animated.View>

          {/* הרכב, פונה שמאלה */}
          <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { transform: [{ translateX: carX }, { translateY: bounce }] }]}>
            <Part x={6} y={74} w={70} h={30} style={s.cabin} />
            <Part x={-12} y={80} w={26} h={18} style={[s.window, s.windowFront]} />
            <Part x={22} y={80} w={26} h={18} style={[s.window, s.windowBack]} />
            <Part x={0} y={98} w={124} h={32} style={s.body} />
            <Part x={-58} y={106} w={8} h={6} style={s.headlight} />
            <Part x={58} y={106} w={6} h={6} style={s.taillight} />
            {[-36, 36].map((x) => (
              <View key={x} style={[s.row, { top: 116 }]}>
                <Animated.View style={[s.wheel, { transform: [{ translateX: x }, { rotate: spin }] }]}>
                  <View style={s.spoke} />
                  <View style={[s.spoke, s.spokeCross]} />
                </Animated.View>
              </View>
            ))}
          </Animated.View>

          {/* הסוללה מעל הרכב, מופיעה כשהכבל מתחבר */}
          <Animated.View pointerEvents="none" style={[s.row, { top: 14, opacity: plug }]}>
            <View style={[s.battery, { transform: [{ translateX: CAR_STOP_X }] }]}>
              <Animated.View style={[s.batteryFill, { transform: [{ translateX: -(FILL_W / 2) }, { scaleX: fill }, { translateX: FILL_W / 2 }] }]} />
            </View>
          </Animated.View>
          <Animated.View pointerEvents="none" style={[s.row, { top: 21, opacity: plug }]}>
            <View style={[s.batteryCap, { transform: [{ translateX: CAR_STOP_X + BATTERY_W / 2 + 3 }] }]} />
          </Animated.View>
        </View>

        <Text style={s.title} accessibilityRole="header">
          Shared EV Charging
        </Text>
        <Percent value={charge} />
      </Pressable>
    </Animated.View>
  );
}

// "טוען 37%" ואז "מוכנים לדרך"
function Percent({ value }: { value: Animated.Value }) {
  const [p, setP] = useState(0);
  useEffect(() => {
    const id = value.addListener(({ value: v }) => setP(Math.round(v * 100)));
    return () => value.removeListener(id);
  }, [value]);
  return <Text style={s.subtitle}>{p >= 100 ? 'מוכנים לדרך' : p > 0 ? `טוען ${p}%` : 'עמדות טעינה פרטיות, קרוב אליך'}</Text>;
}

const glowWeb: ViewStyle = Platform.select({
  web: { boxShadow: '0 0 14px 4px rgba(52,211,153,0.85)' } as ViewStyle,
  default: { shadowColor: '#34D399', shadowOpacity: 1, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } },
})!;

const s = StyleSheet.create({
  screen: { backgroundColor: colors.heroFrom, zIndex: 1000, elevation: 1000 },
  press: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  stage: { width: 340, height: 170 },
  row: { position: 'absolute', left: 0, right: 0, alignItems: 'center' },
  road: { backgroundColor: 'rgba(255,255,255,0.35)', borderRadius: 2 },
  dash: { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 2 },
  post: { backgroundColor: '#F8FAFC', borderTopLeftRadius: 8, borderTopRightRadius: 8 },
  postTop: { backgroundColor: '#E2E8F0', borderRadius: 8 },
  screenLight: { width: 22, height: 14, borderRadius: 4, backgroundColor: '#34D399', ...glowWeb },
  socket: { borderRadius: 7, backgroundColor: '#0F172A' },
  cable: { height: 4, borderRadius: 2, backgroundColor: '#0F172A', marginTop: 1 },
  body: { backgroundColor: '#FFFFFF', borderRadius: 14 },
  cabin: { backgroundColor: '#FFFFFF', borderTopLeftRadius: 26, borderTopRightRadius: 18 },
  window: { backgroundColor: '#0EA5E9', opacity: 0.85 },
  windowFront: { borderTopLeftRadius: 14, borderTopRightRadius: 3 },
  windowBack: { borderTopLeftRadius: 3, borderTopRightRadius: 10 },
  headlight: { backgroundColor: '#FDE047', borderRadius: 3 },
  taillight: { backgroundColor: '#F87171', borderRadius: 3 },
  wheel: { width: 28, height: 28, borderRadius: 14, backgroundColor: '#0F172A', borderWidth: 5, borderColor: '#334155', alignItems: 'center', justifyContent: 'center' },
  spoke: { position: 'absolute', width: 14, height: 3, borderRadius: 2, backgroundColor: '#CBD5E1' },
  spokeCross: { transform: [{ rotate: '90deg' }] },
  battery: { width: BATTERY_W, height: 28, borderRadius: 7, borderWidth: 3, borderColor: '#FFFFFF', overflow: 'hidden', padding: 3 },
  batteryFill: { flex: 1, borderRadius: 3, backgroundColor: '#34D399' },
  batteryCap: { width: 6, height: 14, borderTopRightRadius: 3, borderBottomRightRadius: 3, backgroundColor: '#FFFFFF' },
  title: { color: '#FFFFFF', fontSize: 28, fontWeight: '800', letterSpacing: -0.5, textAlign: 'center' },
  subtitle: { color: '#A7F3D0', fontSize: 15, textAlign: 'center', minHeight: 22 },
});
