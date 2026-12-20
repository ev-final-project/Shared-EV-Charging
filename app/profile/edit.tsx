import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Field, FormScreen, Message, PrimaryButton, colors, styles } from '@/components/ui';
import { peek } from '@/lib/cache';
import { Profile, getMyProfile, updateMyProfile, uploadAvatar } from '@/lib/profile';

const PHONE_RE = /^\+?[0-9\s-]{7,15}$/;

export default function EditProfileScreen() {
  // הטופס נפתח מלא מיד מהזיכרון, ומתעדכן אם השרת מחזיר משהו חדש.
  const cached = peek<Profile>('profile');
  const [profile, setProfile] = useState<Profile | null>(cached ?? null);
  const [fullName, setFullName] = useState(cached && cached.full_name !== 'unknown' ? cached.full_name : '');
  const [phone, setPhone] = useState(cached?.phone ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    getMyProfile()
      .then((p) => {
        setProfile(p);
        // לא דורסים מה שהמשתמש כבר התחיל להקליד בטופס שנפתח מהזיכרון.
        if (cached) return;
        setFullName(p.full_name === 'unknown' ? '' : p.full_name);
        setPhone(p.phone ?? '');
      })
      .catch((e) => setError(e.message));
  }, []);

  async function pickAvatar() {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.7,
    });
    if (result.canceled) return;
    const asset = result.assets[0];
    setUploading(true);
    setError(null);
    try {
      const url = await uploadAvatar(asset.uri, asset.mimeType ?? 'image/jpeg');
      setProfile((p) => (p ? { ...p, avatar_url: url } : p));
    } catch (e) {
      setError(`לא הצלחנו להעלות את התמונה: ${(e as Error).message}`);
    }
    setUploading(false);
  }

  async function onSave() {
    const name = fullName.trim();
    const cleanPhone = phone.trim();
    if (!name) return setError('הזינו שם מלא.');
    if (cleanPhone && !PHONE_RE.test(cleanPhone)) return setError('הזינו מספר טלפון תקין.');
    setSaving(true);
    setError(null);
    try {
      await updateMyProfile({ full_name: name, phone: cleanPhone || null });
      router.back();
    } catch (e) {
      setError((e as Error).message);
      setSaving(false);
    }
  }

  if (!profile) {
    return (
      <View style={[styles.flex, { justifyContent: 'center' }]}>
        {error ? <Message text={error} /> : <ActivityIndicator color={colors.primary} />}
      </View>
    );
  }

  return (
    <FormScreen>
      <Pressable onPress={pickAvatar} accessibilityRole="button" style={{ alignItems: 'center', gap: 8 }}>
        <Avatar url={profile.avatar_url} name={fullName || profile.full_name} />
        {uploading ? <ActivityIndicator color={colors.primary} /> : <Text style={styles.link}>החלפת תמונה</Text>}
      </Pressable>
      <Field label="שם מלא" autoComplete="name" value={fullName} onChangeText={setFullName} />
      <Field
        label="טלפון (לא חובה)"
        placeholder="+972 50 123 4567"
        keyboardType="phone-pad"
        autoComplete="tel"
        value={phone}
        onChangeText={setPhone}
      />
      <Message text={error} />
      <PrimaryButton title="שמירה" onPress={onSave} loading={saving} />
    </FormScreen>
  );
}
