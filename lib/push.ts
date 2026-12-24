// הודעות push באתר (Web Push): רישום ה-service worker, בקשת הרשאה, ושמירת המנוי במסד הנתונים.
// השליחה עצמה: Edge Function בשם send-push, על כל עדכון חדש.
// באייפון: רק כשהאפליקציה מותקנת למסך הבית (iOS 16.4 ומעלה).
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { updateMyProfile } from '@/lib/profile';
import { supabase } from '@/lib/supabase';

const VAPID_PUBLIC_KEY = process.env.EXPO_PUBLIC_VAPID_PUBLIC_KEY ?? '';

export type PushState = 'unsupported' | 'needs-install' | 'not-configured' | 'denied' | 'off' | 'on';

const isIOS = () => typeof navigator !== 'undefined' && /iphone|ipad|ipod/i.test(navigator.userAgent);
const isInstalled = () =>
  typeof window !== 'undefined' &&
  (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);

const supported = () =>
  Platform.OS === 'web' && typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

async function registration() {
  return navigator.serviceWorker.register('/sw.js');
}

export async function getPushState(): Promise<PushState> {
  if (Platform.OS !== 'web') return 'unsupported';
  if (isIOS() && !isInstalled()) return 'needs-install';
  if (!supported()) return 'unsupported';
  if (!VAPID_PUBLIC_KEY) return 'not-configured';
  if (Notification.permission === 'denied') return 'denied';
  const sub = await (await registration()).pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

// המפתח הציבורי בפורמט שהדפדפן מצפה לו.
function keyBytes(base64: string) {
  const padded = (base64 + '='.repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  return Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
}

export async function enablePush(): Promise<void> {
  if (!supported() || !VAPID_PUBLIC_KEY) throw new Error('הודעות לא נתמכות במכשיר הזה.');
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') throw new Error('לא אישרתם הודעות. אפשר לאשר בהגדרות הדפדפן.');
  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(VAPID_PUBLIC_KEY) }));
  const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
  // אותו מכשיר אצל משתמש אחר: מוחקים ושומרים מחדש.
  await supabase.from('push_subscriptions').delete().eq('endpoint', json.endpoint);
  const { error } = await supabase.from('push_subscriptions').insert({ endpoint: json.endpoint, p256dh: json.keys.p256dh, auth: json.keys.auth });
  if (error) throw error;
}

export async function disablePush(): Promise<void> {
  if (!supported()) return;
  const sub = await (await registration()).pushManager.getSubscription();
  if (!sub) return;
  await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
  await sub.unsubscribe();
}

// ---------- עמדות לידי ----------
// נקרא בנפרד מהפרופיל, כדי שהפרופיל ימשיך לעבוד גם לפני שהעמודה קיימת במסד.
export async function getNotifyNearby(): Promise<boolean> {
  const user = (await supabase.auth.getSession()).data.session?.user;
  if (!user) return false;
  const { data, error } = await supabase.from('profiles').select('notify_nearby').eq('id', user.id).single();
  if (error) return false;
  return data.notify_nearby;
}

export async function setNotifyNearby(on: boolean): Promise<void> {
  await updateMyProfile({ notify_nearby: on });
}

// נשמר מעוגל (בערך קילומטר) במסד הנתונים. נקרא כשהמסך הראשי מאתר את המיקום.
export async function updateMyArea(lat: number, lng: number): Promise<void> {
  await supabase.rpc('update_my_area', { p_lat: lat, p_lng: lng });
}

// ---------- עמדה ביתית חדשה ליד הבית ----------
// דלוק כברירת מחדל לכל המשתמשים. מבוסס על כתובת הבית, לא על המיקום.
export async function getNotifyNewNearby(): Promise<boolean> {
  const user = (await supabase.auth.getSession()).data.session?.user;
  if (!user) return true;
  const { data, error } = await supabase.from('profiles').select('notify_new_nearby').eq('id', user.id).single();
  if (error) return true;
  return data.notify_new_nearby;
}

export async function setNotifyNewNearby(on: boolean): Promise<void> {
  await updateMyProfile({ notify_new_nearby: on });
}

// ---------- האפליקציה פתוחה במכשיר הזה ----------
// כל עוד האפליקציה גלויה, המכשיר מדווח "פתוח" כל 20 שניות, ו-send-push לא שולח אליו push
// (העדכון כבר קופץ בתוך האפליקציה). ביציאה מהאפליקציה מדווח "סגור", ואם הדיווח לא הגיע, זה פג אחרי 45 שניות.
const HEARTBEAT_MS = 20_000;

export function usePushPresence(userId: string | null) {
  useEffect(() => {
    if (!userId || !supported()) return;
    let endpoint: string | null = null;
    let timer: ReturnType<typeof setInterval> | null = null;
    let stopped = false;

    const report = (active: boolean) => {
      if (endpoint) supabase.rpc('set_push_active', { p_endpoint: endpoint, p_active: active }).then(() => {}, () => {});
    };
    const sync = () => {
      const visible = document.visibilityState === 'visible';
      if (timer) clearInterval(timer);
      timer = null;
      report(visible);
      if (visible) timer = setInterval(() => report(true), HEARTBEAT_MS);
    };
    const hide = () => report(false);

    navigator.serviceWorker
      .getRegistration('/sw.js')
      .then((reg) => reg?.pushManager.getSubscription())
      .then((sub) => {
        if (stopped || !sub) return;
        endpoint = sub.endpoint;
        sync();
        document.addEventListener('visibilitychange', sync);
        window.addEventListener('pagehide', hide);
      })
      .catch(() => {});

    return () => {
      stopped = true;
      if (timer) clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
      window.removeEventListener('pagehide', hide);
      report(false);
    };
  }, [userId]);
}
