import { Image, Text, View } from 'react-native';

import { colors } from '@/components/ui';

export function Avatar({ url, name, size = 96 }: { url: string | null; name: string; size?: number }) {
  const round = { width: size, height: size, borderRadius: size / 2 };
  if (url) return <Image source={{ uri: url }} style={round} accessibilityLabel={`תמונת הפרופיל של ${name}`} />;
  const initials = name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <View style={[round, { backgroundColor: colors.primaryDark, alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: '#fff', fontSize: size / 2.6, fontWeight: '700' }}>{initials || '?'}</Text>
    </View>
  );
}
