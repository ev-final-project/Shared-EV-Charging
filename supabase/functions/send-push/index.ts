// שולח push על כל עדכון חדש (שורה חדשה ב-notifications), לכל הטלפונים והדפדפנים של המשתמש.
// מופעל מ-Database Webhook על INSERT ב-public.notifications, עם הכותרת x-push-secret.
// מכבד את רמת העדכונים: all = הכל, important = רק חשובים, off = כלום (העדכון עדיין נשמר ברשימה באפליקציה).
// מנוי שפג תוקפו (404/410) נמחק.
// מכשיר שהאפליקציה פתוחה בו עכשיו (active_at בדקה האחרונה) לא מקבל push: העדכון כבר קופץ בתוך האפליקציה.
//
// סודות (npx supabase secrets set ...): VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:...),
// PUSH_WEBHOOK_SECRET. SUPABASE_URL ו-SUPABASE_SERVICE_ROLE_KEY קיימים כברירת מחדל.
import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

type NotificationRow = {
  id: string;
  user_id: string;
  important: boolean;
  title: string;
  body: string | null;
  link: string | null;
};

webpush.setVapidDetails(
  Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com',
  Deno.env.get('VAPID_PUBLIC_KEY')!,
  Deno.env.get('VAPID_PRIVATE_KEY')!,
);

// האפליקציה מדווחת כל 20 שניות כשהיא גלויה. אחרי ACTIVE_MS בלי דיווח המכשיר נחשב סגור.
const ACTIVE_MS = 45_000;

const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);

Deno.serve(async (req) => {
  if (req.headers.get('x-push-secret') !== Deno.env.get('PUSH_WEBHOOK_SECRET')) {
    return new Response('forbidden', { status: 403 });
  }
  const payload = (await req.json()) as { type: string; table: string; record: NotificationRow };
  if (payload.type !== 'INSERT' || payload.table !== 'notifications') return new Response('ignored');
  const n = payload.record;

  const { data: profile } = await db.from('profiles').select('notify_level').eq('id', n.user_id).single();
  const level = profile?.notify_level ?? 'all';
  if (level === 'off' || (level === 'important' && !n.important)) return new Response('muted');

  const { data: subs } = await db.from('push_subscriptions').select('endpoint, p256dh, auth, active_at').eq('user_id', n.user_id);
  const message = JSON.stringify({ title: n.title, body: n.body ?? '', link: n.link ?? '/', tag: n.id });

  let sent = 0;
  for (const sub of subs ?? []) {
    if (sub.active_at && Date.now() - new Date(sub.active_at).getTime() < ACTIVE_MS) continue; // פתוחה במכשיר הזה
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, message, { TTL: 60 * 60 });
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await db.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
      else console.error('push failed', status, (e as Error).message);
    }
  }
  return new Response(JSON.stringify({ sent }), { headers: { 'Content-Type': 'application/json' } });
});
