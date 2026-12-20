import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { DeleteAccountDialog } from '@/components/DeleteAccountDialog';
import { ListRow, Message, colors, radius, shadow } from '@/components/ui';
import { Profile, getMyProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

export default function ProfileScreen() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Reload when coming back from Edit profile.
  useFocusEffect(
    useCallback(() => {
      getMyProfile().then(setProfile).catch((e) => setError(e.message));
      supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ''));
    }, []),
  );

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={s.content}>
      <View style={s.header}>
        <Avatar url={profile?.avatar_url ?? null} name={profile?.full_name ?? ''} size={88} />
        <Text style={s.name}>{profile?.full_name ?? ' '}</Text>
        <Text style={s.muted}>{email}</Text>
        {profile?.phone ? <Text style={s.muted}>{profile.phone}</Text> : null}
      </View>
      <Message text={error} />
      {profile?.role === 'admin' ? (
        <View style={s.group}>
          <ListRow
            icon={{ ios: 'checkmark.seal.fill', android: 'verified_user', web: 'verified_user' }}
            label="ניהול בקשות אימות"
            onPress={() => router.push('/admin/requests')}
          />
        </View>
      ) : null}
      <View style={s.group}>
        <ListRow icon={{ ios: 'person.fill', android: 'person', web: 'person' }} label="עריכת פרופיל" onPress={() => router.push('/profile/edit')} />
        <View style={s.divider} />
        <ListRow icon={{ ios: 'lock.fill', android: 'lock', web: 'lock' }} label="שינוי סיסמה" onPress={() => router.push('/profile/new-password')} />
        <View style={s.divider} />
        <ListRow
          icon={{ ios: 'bell.fill', android: 'notifications', web: 'notifications' }}
          label="הגדרות עדכונים"
          onPress={() => router.push('/profile/notifications')}
        />
      </View>
      <View style={s.group}>
        <ListRow
          icon={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' }}
          label="התנתקות"
          danger
          onPress={() => supabase.auth.signOut()}
        />
        <View style={s.divider} />
        <ListRow
          icon={{ ios: 'trash', android: 'delete', web: 'delete' }}
          label="מחיקת חשבון"
          danger
          onPress={() => setDeleting(true)}
        />
      </View>
      <DeleteAccountDialog visible={deleting} onClose={() => setDeleting(false)} />
    </ScrollView>
  );
}

const s = StyleSheet.create({
  content: { padding: 20, gap: 16, maxWidth: 480, width: '100%', alignSelf: 'center' },
  header: { alignItems: 'center', gap: 4, paddingVertical: 12 },
  name: { fontSize: 24, fontWeight: '800', color: colors.text, marginTop: 10, letterSpacing: -0.4 },
  muted: { color: colors.muted, fontSize: 15 },
  group: { backgroundColor: colors.card, borderRadius: radius.lg, overflow: 'hidden', ...shadow },
  divider: { height: 1, backgroundColor: colors.border, marginStart: 64 },
});
