-- שלב 1.5: אימות זהות ואישור אדמין (US-96 עד US-101).
-- המשתמש מגיש בקשה עם מסמך, ורק אדמין מאשר או דוחה. כל האכיפה כאן, לא במסכים.

-- ---------- תפקיד אדמין ----------
alter table public.profiles
  add column role text not null default 'user' check (role in ('user', 'admin'));

-- security definer: כדי שמדיניות על profiles תוכל לקרוא ל-is_admin בלי לולאה.
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin');
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- ---------- סגירת פרצות ב-profiles ----------
-- עד עכשיו משתמש יכול היה להפוך את עצמו למארח. מעכשיו רק אישור אדמין משנה את is_host.
revoke update on public.profiles from anon, authenticated;
grant update (full_name, avatar_url, phone) on public.profiles to authenticated;
update public.profiles set is_host = false where is_host;

-- הטלפון היה גלוי לכל מי שמחובר. מעכשיו כל אחד קורא רק את עצמו, ואדמין את כולם.
drop policy "Authenticated users can read profiles" on public.profiles;
create policy "Users read their own profile, admins read all"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() or public.is_admin());

-- ---------- בקשות ----------
create table public.verification_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('identity', 'host')),
  file_paths text[] not null check (cardinality(file_paths) between 1 and 5),
  address text check (char_length(address) <= 200),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  reason text,
  created_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  -- לבקשת מארח חייבת להיות כתובת
  check (kind = 'identity' or nullif(trim(address), '') is not null)
);

-- בקשה אחת ממתינה לכל סוג; אחרי דחייה אפשר להגיש שוב.
create unique index one_pending_request_per_kind
  on public.verification_requests (user_id, kind) where status = 'pending';

alter table public.verification_requests enable row level security;

-- המשתמש ממלא רק את העמודות האלה. סטטוס וסיבה נקבעים רק ב-review_request.
revoke all on public.verification_requests from anon, authenticated;
grant select on public.verification_requests to authenticated;
grant insert (kind, file_paths, address) on public.verification_requests to authenticated;

create policy "Users read their own requests, admins read all"
  on public.verification_requests for select
  to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- קבצים רק מהתיקייה של המשתמש; בקשת מארח רק אחרי אימות זהות; אין הגשה למה שכבר אושר.
create policy "Users submit their own requests"
  on public.verification_requests for insert
  to authenticated
  with check (
    user_id = auth.uid()
    and not exists (
      select 1 from unnest(file_paths) as path
      where path is null or split_part(path, '/', 1) <> auth.uid()::text
    )
    and exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and case kind when 'identity' then not p.identity_verified else p.identity_verified and not p.is_host end
    )
  );

-- אישור או דחייה של בקשה, ועדכון הפרופיל באותה פעולה. רק לאדמין.
create function public.review_request(p_id uuid, p_approve boolean, p_reason text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.verification_requests;
begin
  if not public.is_admin() then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_approve is null then
    raise exception 'decision required';
  end if;
  if not p_approve and nullif(trim(p_reason), '') is null then
    raise exception 'reason required';
  end if;

  update public.verification_requests
  set status = case when p_approve then 'approved' else 'rejected' end,
      reason = case when p_approve then null else trim(p_reason) end,
      reviewed_by = auth.uid(),
      reviewed_at = now()
  where id = p_id and status = 'pending' and user_id <> auth.uid()  -- אדמין לא מאשר את עצמו
  returning * into r;

  if not found then
    raise exception 'request not found, already reviewed, or your own';
  end if;

  if p_approve then
    update public.profiles
    set identity_verified = identity_verified or r.kind = 'identity',
        is_host = is_host or r.kind = 'host'
    where id = r.user_id;
  end if;
end;
$$;

revoke execute on function public.review_request(uuid, boolean, text) from public, anon;
grant execute on function public.review_request(uuid, boolean, text) to authenticated;

-- ---------- אחסון פרטי למסמכים ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verification-docs', 'verification-docs', false, 10485760,
        array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

create policy "Users upload their own verification docs"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Owner and admins see verification docs"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'verification-docs'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

-- האדמין מוחק את המסמך אחרי ההחלטה.
create policy "Admins delete verification docs"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'verification-docs' and public.is_admin());
