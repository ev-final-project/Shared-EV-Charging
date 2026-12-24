-- לא שולחים push למכשיר שהאפליקציה פתוחה בו עכשיו: שם העדכון כבר קופץ בתוך האפליקציה.
-- כל מכשיר מדווח "פתוח" כל כמה שניות כשהאפליקציה גלויה, ו"סגור" כשיוצאים ממנה.
-- send-push מדלג על מנוי שדיווח "פתוח" בדקה האחרונה. מכשירים אחרים של אותו משתמש עדיין מקבלים.
-- (לא מסננים ב-service worker: באייפון, push שלא מוצג גורם לביטול ההרשאה.)

alter table public.push_subscriptions add column active_at timestamptz;

create function public.set_push_active(p_endpoint text, p_active boolean)
returns void
language sql
security definer
set search_path = ''
as $$
  update public.push_subscriptions
  set active_at = case when p_active then now() end
  where endpoint = p_endpoint and user_id = auth.uid();
$$;

revoke execute on function public.set_push_active(text, boolean) from public, anon;
grant execute on function public.set_push_active(text, boolean) to authenticated;
