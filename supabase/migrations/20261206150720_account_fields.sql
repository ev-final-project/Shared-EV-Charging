-- Stage 1: phone, host flag, avatars bucket.
alter table public.profiles
  add column phone text,
  add column is_host boolean not null default false;

-- Users may edit only these columns of their own row (identity_verified stays server-only).
revoke update on public.profiles from authenticated;
grant update (full_name, avatar_url, phone, is_host) on public.profiles to authenticated;

-- Avatars: public read, each user writes only inside their own folder "<user id>/...".
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true);

create policy "Users upload their own avatar"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users replace their own avatar"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Users delete their own avatar"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
