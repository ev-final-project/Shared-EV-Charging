// מתג מפה | רשימה. רואים תמיד רק אחת מהן. משותף למסך הראשי ול"העמדות שלי".
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon, IconName, colors, radius, shadow } from '@/components/ui';

export type MapOrList = 'map' | 'list';

export function ViewToggle({ value, onChange }: { value: MapOrList; onChange: (v: MapOrList) => void }) {
  return (
    <View style={s.wrap}>
      <View style={s.toggle} accessibilityRole="tablist">
        <ToggleButton label="מפה" icon={{ ios: 'map.fill', android: 'map', web: 'map' }} active={value === 'map'} onPress={() => onChange('map')} />
        <ToggleButton label="רשימה" icon={{ ios: 'list.bullet', android: 'list', web: 'list' }} active={value === 'list'} onPress={() => onChange('list')} />
      </View>
    </View>
  );
}

function ToggleButton({ label, icon, active, onPress }: { label: string; icon: IconName; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={onPress} style={[s.btn, active && s.btnActive]}>
      <Icon name={icon} size={18} color={active ? colors.primaryDark : colors.muted} />
      <Text style={[s.text, active && { color: colors.primaryDark }]}>{label}</Text>
    </Pressable>
  );
}

// המפה בתוך המסך (לא מסך מלא): כרטיס מעוגל בין הכותרת לסרגל הטאבים.
export const mapBoxStyle = StyleSheet.create({
  box: {
    flex: 1,
    marginHorizontal: 12,
    marginBottom: 12,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sheet: { position: 'absolute', start: 10, end: 10, bottom: 10, alignItems: 'center' },
  pill: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 7,
    ...shadow,
  },
  pillText: { fontSize: 13, fontWeight: '700', color: colors.text },
});

const s = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingBottom: 12, alignItems: 'center' },
  toggle: { flexDirection: 'row', width: '100%', maxWidth: 640, backgroundColor: colors.field, borderRadius: radius.pill, padding: 4, gap: 4 },
  btn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40, borderRadius: radius.pill },
  btnActive: { backgroundColor: colors.card, ...shadow },
  text: { fontSize: 15, fontWeight: '700', color: colors.muted },
});
