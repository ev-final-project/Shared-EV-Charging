// בקשה להפוך למארח (US-99). זמני: המסך המלא נבנה בשלב 1.5 בענף stage-1.5/b-verification.
import { router } from 'expo-router';
import { View } from 'react-native';

import { EmptyState, PrimaryButton, colors } from '@/components/ui';

export default function Screen() {
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <EmptyState icon={{ ios: 'hammer', android: 'home', web: 'home' }} title="בקשה להפוך למארח" text="המסך הזה בבנייה - עדכונים בהמשך.." />
      <View style={{ padding: 20, width: '100%', maxWidth: 440, alignSelf: 'center' }}>
        <PrimaryButton title="חזרה" variant="outline" onPress={() => (router.canGoBack() ? router.back() : router.replace('/hosting'))} />
      </View>
    </View>
  );
}
