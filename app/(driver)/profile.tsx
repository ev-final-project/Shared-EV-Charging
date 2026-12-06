import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Message, PrimaryButton, colors, styles } from '@/components/ui';
import { switchMode } from '@/lib/mode';
import { Profile, getMyProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

export default function ProfileScreen() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);

  // Reload when coming back from Edit profile.
  useFocusEffect(
    useCallback(() => {
      getMyProfile().then(setProfile).catch((e) => setError(e.message));
      supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''));
    }, []),
  );

  return (
    <ScrollView style={styles.flex} contentContainerStyle={{ padding: 20, gap: 14, maxWidth: 420, width: '100%', alignSelf: 'center' }}>
      <View style={{ alignItems: 'center', gap: 6, marginVertical: 12 }}>
        <Avatar url={profile?.avatar_url ?? null} name={profile?.full_name ?? ''} />
        <Text style={styles.title}>{profile?.full_name ?? ' '}</Text>
        <Text style={{ color: colors.muted }}>{email}</Text>
        {profile?.phone ? <Text style={{ color: colors.muted }}>{profile.phone}</Text> : null}
      </View>
      <Message text={error} />
      <PrimaryButton title="Switch to hosting" onPress={() => switchMode('host')} />
      <PrimaryButton title="Edit profile" onPress={() => router.push('/profile/edit')} />
      <PrimaryButton title="Change password" variant="outline" onPress={() => router.push('/profile/new-password')} />
      <PrimaryButton title="Sign out" variant="outline" onPress={() => supabase.auth.signOut()} />
    </ScrollView>
  );
}
