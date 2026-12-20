-- מחיקת חשבון מתוך האפליקציה (US-119, נדרש ב-App Store).
-- מוחקים את המשתמש מ-auth.users, וכל השאר נמחק ב-cascade:
-- profiles -> עמדות (מיקום ותמונות), בקשות אימות, עדכונים.
-- הקבצים באחסון לא נמחקים ב-cascade: האפליקציה מוחקת אותם (lib/account.ts).

create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid := auth.uid();
begin
  if v_id is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;

  -- לא משאירים את המערכת בלי אדמין.
  if exists (select 1 from public.profiles where id = v_id and role = 'admin')
     and not exists (select 1 from public.profiles where role = 'admin' and id <> v_id) then
    raise exception 'last admin' using errcode = 'P0001';
  end if;

  delete from auth.users where id = v_id;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- עד עכשיו רק אדמין מחק מסמכי אימות. משתמש שמוחק את החשבון מוחק גם את שלו.
create policy "Users delete their own verification docs"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'verification-docs' and (storage.foldername(name))[1] = auth.uid()::text);
