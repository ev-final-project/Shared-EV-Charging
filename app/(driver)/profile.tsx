import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { useBusy } from '@/components/BusyOverlay';
import { DeleteAccountDialog } from '@/components/DeleteAccountDialog';
import { ListRow, Message, Skeleton, colors, radius, shadow } from '@/components/ui';
import { useCached } from '@/lib/cache';
import { Profile, getMyProfile } from '@/lib/profile';
import { currentUser, supabase } from '@/lib/supabase';

const getEmail = async () => (await currentUser())?.email ?? '';

export default function ProfileScreen() {
  // מה שכבר נטען מוצג מיד, ומתרענן ברקע (גם בחזרה מעריכת הפרופיל).
  const { data: profile, error } = useCached<Profile>('profile', getMyProfile);
  const { data: email } = useCached<string>('email', getEmail);
  const [deleting, setDeleting] = useState(false);
  const busy = useBusy();

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={s.content}>
      <View style={s.header}>
        {profile ? (
          <>
            <Avatar url={profile.avatar_url} name={profile.full_name} size={88} verified={profile.is_host} />
            <Text style={s.name}>{profile.full_name}</Text>
            {profile.is_host ? <Text style={s.verified}>ספק מאומת לאירוח</Text> : null}
          </>
        ) : (
          <>
            <Skeleton width={88} height={88} radius={44} />
            <Skeleton width={160} height={24} style={{ marginTop: 14 }} />
          </>
        )}
        {email ? <Text style={s.muted}>{email}</Text> : <Skeleton width={190} height={16} style={{ marginTop: 4 }} />}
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
          <View style={s.divider} />
          <ListRow
            icon={{ ios: 'doc.text.fill', android: 'description', web: 'description' }}
            label="שאלות הטופס לבעלי עמדות"
            onPress={() => router.push('/admin/questions')}
          />
        </View>
      ) : null}
      <View style={s.group}>
        <ListRow
          icon={{ ios: 'calendar', android: 'calendar_month', web: 'calendar_month' }}
          label="ההזמנות שלי"
          onPress={() => router.push('/profile/bookings')}
        />
      </View>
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
          onPress={() => busy.run(() => supabase.auth.signOut(), 'מתנתקים…').catch(() => {})}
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
  verified: { color: colors.primaryDark, fontSize: 14, fontWeight: '700' },
  group: { backgroundColor: colors.card, borderRadius: radius.lg, overflow: 'hidden', ...shadow },
  divider: { height: 1, backgroundColor: colors.border, marginStart: 64 },
});
