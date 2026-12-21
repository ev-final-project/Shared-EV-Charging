-- צ'אט בין הנהג לבעלים על בקשת טעינה, עם הודעות מוכנות כדי לא להקליד.
-- "הגעתי" נשלח ע"י הנהג (לא הבעלים): הבקשה עוברת לטעינה, ונשלחת הודעה לבעלים בצ'אט.
-- כל הודעה בצ'אט יוצרת עדכון לצד השני (ומשם push).

create table public.request_messages (
  id uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.charge_requests (id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  body text not null check (char_length(trim(body)) between 1 and 300),
  created_at timestamptz not null default now()
);

create index request_messages_request_idx on public.request_messages (request_id, created_at);

alter table public.request_messages enable row level security;

-- הצד של המשתמש בבקשה: 'driver', 'host', או null.
create function public.request_party(p_request uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when r.driver_id = auth.uid() then 'driver'
    when s.host_id = auth.uid() then 'host'
  end
  from public.charge_requests r
  join public.stations s on s.id = r.station_id
  where r.id = p_request;
$$;

revoke execute on function public.request_party(uuid) from public, anon;
grant execute on function public.request_party(uuid) to authenticated;

revoke all on public.request_messages from anon, authenticated;
grant select on public.request_messages to authenticated;
grant insert (request_id, body) on public.request_messages to authenticated;

create policy "The driver and the host read the chat"
  on public.request_messages for select
  to authenticated
  using (public.request_party(request_id) is not null or public.is_admin());

-- כותבים רק מאישור הבעלים ועד סיום הטעינה (ועוד שעתיים אחריו, לתודה).
create policy "The driver and the host write while the request is active"
  on public.request_messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and public.request_party(request_id) is not null
    and exists (
      select 1 from public.charge_requests r
      where r.id = request_id
        and (r.status in ('approved', 'confirmed', 'on_the_way', 'charging')
             or (r.status = 'done' and r.updated_at > now() - interval '2 hours'))
    )
  );

alter publication supabase_realtime add table public.request_messages;

-- הודעה בצ'אט -> עדכון לצד השני.
create function public.notify_request_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.charge_requests;
  v_host uuid;
  v_to uuid;
  v_from text;
begin
  select * into r from public.charge_requests where id = new.request_id;
  select host_id into v_host from public.stations where id = r.station_id;
  v_to := case when new.sender_id = r.driver_id then v_host else r.driver_id end;
  select split_part(full_name, ' ', 1) into v_from from public.profiles where id = new.sender_id;
  insert into public.notifications (user_id, type, important, title, body, link)
  values (v_to, 'chat_message', true, 'הודעה מ' || v_from, new.body, '/chat?id=' || new.request_id);
  return new;
end;
$$;

revoke execute on function public.notify_request_message() from public, anon, authenticated;

create trigger notify_request_message
  after insert on public.request_messages
  for each row execute function public.notify_request_message();

-- הנהג: "הגעתי". מאושר (גם אם לא לחץ "יוצאים עכשיו") או בדרך -> בעמדה וטוען.
create function public.driver_arrived(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.charge_requests := public.lock_request(p_id, 'driver');
begin
  if r.status not in ('confirmed', 'on_the_way') then
    raise exception 'אפשר לסמן הגעה רק אחרי שאישרת ויצאת לדרך';
  end if;
  if r.status = 'confirmed' and public.station_is_busy(r.station_id) then
    raise exception 'העמדה תפוסה עכשיו';
  end if;
  update public.charge_requests set status = 'charging', updated_at = now() where id = p_id;
  insert into public.request_messages (request_id, sender_id, body) values (p_id, auth.uid(), 'הגעתי לעמדה');
end;
$$;

revoke execute on function public.driver_arrived(uuid) from public, anon;
grant execute on function public.driver_arrived(uuid) to authenticated;
