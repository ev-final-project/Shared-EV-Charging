-- שלב 9 (מוקדם): עדכונים בתוך האפליקציה (US-73, US-79) ורמת עדכונים לכל משתמש.
-- העדכונים נוצרים רק בטריגרים כאן. האפליקציה קוראת אותם, מסמנת כנקרא ומקבלת חדשים בזמן אמת.
-- הזמנות (US-74 עד US-77) יוסיפו טריגרים משלהן לאותה טבלה.

-- ---------- רמת עדכונים ----------
-- all: כל העדכונים קופצים. important: רק אישורים, דחיות ובקשות לטיפול. off: לא קופץ כלום.
-- בכל הרמות העדכונים נשמרים ברשימה.
alter table public.profiles
  add column notify_level text not null default 'all' check (notify_level in ('all', 'important', 'off'));

grant update (notify_level) on public.profiles to authenticated;

-- ---------- עדכונים ----------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null,          -- new_user, new_request, request_approved, request_rejected, ...
  important boolean not null default false,
  title text not null,
  body text,
  link text,                   -- מסך באפליקציה שהעדכון פותח, למשל /hosting
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_created_idx on public.notifications (user_id, created_at desc);

alter table public.notifications enable row level security;

-- כל אחד רואה רק את שלו, ומשנה רק את סימון הקריאה.
revoke all on public.notifications from anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;

create policy "Users read their own notifications"
  on public.notifications for select
  to authenticated
  using (user_id = auth.uid());

create policy "Users mark their own notifications as read"
  on public.notifications for update
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- עדכונים חדשים נשלחים לאפליקציה בזמן אמת (Realtime מכבד את ה-RLS למעלה).
alter publication supabase_realtime add table public.notifications;

-- ---------- שליחה לכל האדמינים ----------
create function public.notify_admins(p_type text, p_important boolean, p_title text, p_body text, p_link text, p_except uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, important, title, body, link)
  select p.id, p_type, p_important, p_title, p_body, p_link
  from public.profiles p
  where p.role = 'admin' and p.id is distinct from p_except;
$$;

-- פנימית בלבד: נקראת מהטריגרים, לא מהאפליקציה.
revoke execute on function public.notify_admins(text, boolean, text, text, text, uuid) from public, anon, authenticated;

-- ---------- משתמש חדש נרשם -> אדמינים ----------
create function public.notify_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.notify_admins('new_user', false, 'משתמש חדש נרשם', new.full_name, null, new.id);
  return new;
end;
$$;

create trigger notify_new_user
  after insert on public.profiles
  for each row execute function public.notify_new_user();

-- ---------- בקשת אימות חדשה -> אדמינים ----------
create function public.notify_new_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
begin
  select full_name into v_name from public.profiles where id = new.user_id;
  perform public.notify_admins(
    'new_request',
    true,
    case new.kind when 'identity' then 'בקשת אימות זהות חדשה' else 'בקשה חדשה להפוך למארח' end,
    v_name,
    '/admin/request-details?id=' || new.id,
    new.user_id
  );
  return new;
end;
$$;

create trigger notify_new_request
  after insert on public.verification_requests
  for each row execute function public.notify_new_request();

-- ---------- החלטת אדמין -> המשתמש ----------
create function public.notify_request_reviewed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (user_id, type, important, title, body, link)
  values (
    new.user_id,
    case new.status when 'approved' then 'request_approved' else 'request_rejected' end,
    true,
    case
      when new.kind = 'identity' and new.status = 'approved' then 'אימות הזהות אושר'
      when new.kind = 'identity' then 'אימות הזהות נדחה'
      when new.status = 'approved' then 'אושרת כמארח'
      else 'בקשת האירוח נדחתה'
    end,
    case
      when new.status = 'rejected' then 'הסיבה: ' || new.reason
      when new.kind = 'identity' then 'אפשר עכשיו לבקש להפוך למארח.'
      else 'אפשר להוסיף את העמדה הראשונה שלך.'
    end,
    '/hosting'
  );
  return new;
end;
$$;

create trigger notify_request_reviewed
  after update of status on public.verification_requests
  for each row
  when (old.status = 'pending' and new.status in ('approved', 'rejected'))
  execute function public.notify_request_reviewed();
