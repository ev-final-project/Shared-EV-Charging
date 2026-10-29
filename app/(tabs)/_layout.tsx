import { Tabs } from 'expo-router';

export default function TabLayout() {
  return (
    <Tabs>
      <Tabs.Screen name="index" options={{ title: 'חיפוש' }} />
      <Tabs.Screen name="profile" options={{ title: 'הפרופיל שלי' }} />
    </Tabs>
  );
}
