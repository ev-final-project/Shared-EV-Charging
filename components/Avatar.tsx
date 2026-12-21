import { Image, Text, View } from 'react-native';

import { Icon, colors } from '@/components/ui';

// verified: ספק מאומת לאירוח. סימן V קטן בפינה.
export function Avatar({ url, name, size = 96, verified }: { url: string | null; name: string; size?: number; verified?: boolean }) {
  const round = { width: size, height: size, borderRadius: size / 2 };
  const initials = name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <View style={round}>
      {url ? (
        <Image source={{ uri: url }} style={round} accessibilityLabel={`תמונת הפרופיל של ${name}`} />
      ) : (
        <View style={[round, { backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'center' }]}>
          <Text style={{ color: '#fff', fontSize: size / 2.6, fontWeight: '700' }}>{initials || '?'}</Text>
        </View>
      )}
      {verified ? <VerifiedMark size={Math.max(16, size / 3.5)} style={{ position: 'absolute', bottom: 0, end: 0 }} /> : null}
    </View>
  );
}

// V של ספק מאומת: עיגול ירוק עם וי ומסגרת לבנה.
export function VerifiedMark({ size = 16, style }: { size?: number; style?: object }) {
  return (
    <View
      accessibilityLabel="ספק מאומת"
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: colors.primary,
          borderWidth: 2,
          borderColor: '#fff',
          alignItems: 'center',
          justifyContent: 'center',
        },
        style,
      ]}>
      <Icon name={{ ios: 'checkmark', android: 'check', web: 'check' }} size={size * 0.6} color="#fff" />
    </View>
  );
}
