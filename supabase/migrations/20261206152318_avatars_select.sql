-- Storage needs SELECT on the object row to update or delete it.
create policy "Users see their own avatar objects"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
