-- Five queue fixes (decided 2026-12-21):
-- 1. A driver can join the queue while the station is busy (someone on the way or charging), as long as
--    it is open. Only approval waits.
-- 2. One approved driver per station at a time (approved, confirmed or on the way). The owner may approve
--    the next driver while someone is still charging.
-- 3. No-show: the owner can mark "didn't arrive" (new status no_show). It also happens by itself 30 minutes
--    after the trip's arrival time if the driver never pressed "הגעתי".
-- 4. A waiting request expires after 2 hours. The driver's app refreshes the arrival time (update_request_eta).
-- 5. When the station frees up: the owner hears how many are waiting and who is next. The approved driver,
--    or else the first in the queue, hears it's their turn.
-- Expiry runs every minute with pg_cron as well as at the start of every action.

-- ---------- New status: no_show ----------
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.charge_requests'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%''waiting''%' and pg_get_constraintdef(oid) like '%''expired''%'
      and pg_get_constraintdef(oid) not like '%window_start%'
  loop
    execute format('alter table public.charge_requests drop constraint %I', c);
  end loop;
end $$;

alter table public.charge_requests add constraint charge_requests_status_check check (status in (
  'waiting', 'approved', 'confirmed', 'on_the_way', 'charging', 'done', 'rejected', 'cancelled', 'expired', 'no_show'
));

create or replace function public.stamp_request_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status is distinct from old.status then
    case new.status
      when 'approved' then new.approved_at := now();
      when 'confirmed' then new.confirmed_at := now();
      when 'charging' then new.charging_at := now();
      when 'done' then new.finished_at := now();
      when 'rejected', 'cancelled', 'expired', 'no_show' then new.ended_at := now();
      else null;
    end case;
  end if;
  return new;
end;
$$;

-- ---------- 3 + 4: expiry ----------
create or replace function public.expire_stale_requests()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The arrival window passed and the driver never set out.
  update public.charge_requests
  set status = 'expired', updated_at = now()
  where status in ('approved', 'confirmed') and window_end < now();

  -- Waiting for more than 2 hours.
  update public.charge_requests
  set status = 'expired', updated_at = now()
  where status = 'waiting' and created_at < now() - interval '2 hours';

  -- On the way, 30 minutes past the arrival time, and never pressed "הגעתי".
  update public.charge_requests
  set status = 'no_show', updated_at = now()
  where status = 'on_the_way'
    and trip_started_at + make_interval(mins => coalesce(trip_eta_minutes, eta_minutes) + 30) < now();
end;
$$;

revoke execute on function public.expire_stale_requests() from public, anon, authenticated;

-- ---------- 1: join the queue while busy ----------
create or replace function public.request_charge(p_station uuid, p_minutes integer, p_eta integer, p_distance numeric)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.stations;
  v_id uuid;
begin
  perform public.expire_stale_requests();
  select * into s from public.stations where id = p_station;
  if s.id is null or s.status <> 'active' then
    raise exception 'העמדה לא זמינה';
  end if;
  if s.host_id = auth.uid() then
    raise exception 'זו העמדה שלך';
  end if;
  if not public.station_is_open(p_station) then
    raise exception 'העמדה סגורה עכשיו';
  end if;
  if not public.station_form_complete(p_station) then
    raise exception 'העמדה עוד לא מוכנה לקבל בקשות';
  end if;
  if exists (
    select 1 from public.charge_requests
    where driver_id = auth.uid() and status in ('waiting', 'approved', 'confirmed', 'on_the_way', 'charging')
  ) then
    raise exception 'כבר יש לך בקשה פעילה. בטלו אותה כדי לבקש עמדה אחרת.';
  end if;
  insert into public.charge_requests (station_id, driver_id, minutes_requested, eta_minutes, distance_km)
  values (p_station, auth.uid(), p_minutes, p_eta, p_distance)
  returning id into v_id;
  return v_id;
end;
$$;

-- ---------- 2: one approved driver at a time ----------
create or replace function public.approve_request(p_id uuid, p_window_start timestamptz, p_window_end timestamptz)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.charge_requests := public.lock_request(p_id, 'host');
begin
  if r.status <> 'waiting' then
    raise exception 'הבקשה כבר לא ממתינה';
  end if;
  -- Locks the station's requests so two approvals at the same moment can't both pass.
  perform 1 from public.charge_requests where station_id = r.station_id for update;
  if exists (
    select 1 from public.charge_requests
    where station_id = r.station_id and id <> p_id and status in ('approved', 'confirmed', 'on_the_way')
  ) then
    raise exception 'כבר יש נהג מאושר לעמדה. אפשר לאשר את הבא כשהוא יגיע, יבטל או לא יגיע.';
  end if;
  if p_window_end <= p_window_start or p_window_end <= now() then
    raise exception 'חלון ההגעה לא תקין';
  end if;
  if p_window_end - p_window_start > interval '3 hours' or p_window_start > now() + interval '1 day' then
    raise exception 'חלון ההגעה ארוך או רחוק מדי';
  end if;
  update public.charge_requests
  set status = 'approved', window_start = p_window_start, window_end = p_window_end, updated_at = now()
  where id = p_id;
end;
$$;

-- ---------- 3: the owner marks "didn't arrive" ----------
create function public.mark_no_show(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.charge_requests := public.lock_request(p_id, 'host');
begin
  if r.status not in ('confirmed', 'on_the_way') then
    raise exception 'אפשר לסמן "לא הגיע" רק לנהג שאישר או שבדרך';
  end if;
  update public.charge_requests set status = 'no_show', updated_at = now() where id = p_id;
end;
$$;

revoke execute on function public.mark_no_show(uuid) from public, anon;
grant execute on function public.mark_no_show(uuid) to authenticated;

-- ---------- 4: the driver's app refreshes the arrival time while waiting ----------
create function public.update_request_eta(p_id uuid, p_eta integer, p_distance numeric)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.charge_requests := public.lock_request(p_id, 'driver');
begin
  if r.status not in ('waiting', 'approved', 'confirmed') then
    return;
  end if;
  update public.charge_requests
  set eta_minutes = greatest(0, least(p_eta, 600)), distance_km = greatest(0, p_distance), updated_at = now()
  where id = p_id;
end;
$$;

revoke execute on function public.update_request_eta(uuid, integer, numeric) from public, anon;
grant execute on function public.update_request_eta(uuid, integer, numeric) to authenticated;

-- ---------- 5: who is next ----------
-- The first waiting request by the owner's weights (same formula as station_queue).
create function public.first_in_queue(p_station uuid)
returns table (id uuid, driver_id uuid, driver_name text, eta_minutes integer, minutes_requested integer, waiting integer)
language sql
stable
security definer
set search_path = ''
as $$
  with w as (
    select q.* from public.stations s, public.queue_weights(s.host_id) q where s.id = p_station
  ),
  waiting as (
    select r.*, max(r.eta_minutes) over () as max_eta, max(r.minutes_requested) over () as max_minutes,
      count(*) over () as n
    from public.charge_requests r
    where r.station_id = p_station and r.status = 'waiting'
  )
  select x.id, x.driver_id, split_part(p.full_name, ' ', 1), x.eta_minutes, x.minutes_requested, x.n::integer
  from waiting x
  cross join w
  left join public.profiles p on p.id = x.driver_id
  order by
    w.arrival_weight * coalesce(x.eta_minutes::numeric / nullif(x.max_eta, 0), 0)
    + w.charge_weight * coalesce(x.minutes_requested::numeric / nullif(x.max_minutes, 0), 0),
    x.created_at
  limit 1;
$$;

revoke execute on function public.first_in_queue(uuid) from public, anon, authenticated;

create or replace function public.on_station_freed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_host uuid;
  v_station text;
  v_next record;
  v_approved public.charge_requests;
  v_link text := '/stations/queue?id=' || new.station_id;
begin
  -- Freed: the charge ended or the driver on the way dropped out. Or the approved driver dropped out
  -- before leaving, so the owner can approve the next one.
  if not (
    (old.status in ('on_the_way', 'charging') and new.status in ('done', 'cancelled', 'no_show', 'expired'))
    or (old.status in ('approved', 'confirmed') and new.status in ('cancelled', 'expired', 'no_show', 'rejected'))
  ) then
    return new;
  end if;
  -- Someone else is still on the way or charging: not free yet. That one's ending will run this again.
  if public.station_is_busy(new.station_id) then
    return new;
  end if;

  if old.status in ('on_the_way', 'charging') then
    perform public.alert_nearby(new.station_id);
  end if;

  select host_id, name into v_host, v_station from public.stations where id = new.station_id;
  select * into v_approved from public.charge_requests
  where station_id = new.station_id and status in ('approved', 'confirmed') limit 1;

  if v_approved.id is not null then
    insert into public.notifications (user_id, type, important, title, body, link)
    values (v_approved.driver_id, 'station_free_go', true, 'העמדה התפנתה',
      v_station || ': אפשר לצאת לדרך בחלון שנקבע.', '/profile/request?id=' || v_approved.id);
    return new;
  end if;

  select * into v_next from public.first_in_queue(new.station_id);
  if v_next.id is null then
    insert into public.notifications (user_id, type, important, title, body, link)
    values (v_host, 'station_free', false, 'העמדה פנויה', v_station || ': אין ממתינים בתור.', v_link);
    return new;
  end if;

  insert into public.notifications (user_id, type, important, title, body, link)
  values (v_host, 'station_free', true,
    'העמדה פנויה · ' || v_next.waiting || case when v_next.waiting = 1 then ' ממתין/ה' else ' ממתינים' end,
    v_station || ': הבא בתור ' || coalesce(v_next.driver_name, 'נהג/ת') || ' (הגעה בעוד ' || v_next.eta_minutes
      || ' דק׳, ' || v_next.minutes_requested || ' דק׳ טעינה). אשרו עם חלון הגעה.',
    v_link);
  insert into public.notifications (user_id, type, important, title, body, link)
  values (v_next.driver_id, 'queue_next', true, 'אתם הבאים בתור',
    v_station || ' התפנתה. מחכים לאישור הבעלים עם חלון הגעה.', '/profile/request?id=' || v_next.id);
  return new;
end;
$$;

-- ---------- Notifications for the new and changed endings ----------
create or replace function public.notify_charge_request()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_host uuid;
  v_station text;
  v_driver text;
  v_window text;
  v_host_link text := '/stations/queue?id=' || new.station_id;
  v_driver_link text := '/profile/request?id=' || new.id;
begin
  select host_id, name into v_host, v_station from public.stations where id = new.station_id;
  select split_part(full_name, ' ', 1) into v_driver from public.profiles where id = new.driver_id;
  v_window := to_char(new.window_start at time zone 'Asia/Jerusalem', 'HH24:MI') || '–'
    || to_char(new.window_end at time zone 'Asia/Jerusalem', 'HH24:MI');

  if tg_op = 'INSERT' then
    insert into public.notifications (user_id, type, important, title, body, link)
    values (v_host, 'charge_request_new', true, 'בקשת טעינה חדשה מ' || v_driver,
      v_station || ': ' || new.minutes_requested || ' דק׳ טעינה, הגעה בעוד ' || new.eta_minutes || ' דק׳.', v_host_link);
    return new;
  end if;

  if new.status = old.status then
    return new;
  end if;

  case new.status
    when 'approved' then
      insert into public.notifications (user_id, type, important, title, body, link)
      values (new.driver_id, 'charge_request_approved', true, 'הבקשה שלך אושרה',
        'חלון ההגעה: ' || v_window || '. פתחו את הפרטים ואשרו.', v_driver_link);
    when 'rejected' then
      insert into public.notifications (user_id, type, important, title, body, link)
      values (new.driver_id, 'charge_request_rejected', true, 'הבקשה לא אושרה', v_station, v_driver_link);
    when 'confirmed' then
      insert into public.notifications (user_id, type, important, title, body, link)
      values (v_host, 'charge_request_confirmed', true, 'חלון ההגעה אושר על ידי ' || v_driver,
        v_station || ', ' || v_window || '.', v_host_link);
    when 'on_the_way' then
      insert into public.notifications (user_id, type, important, title, body, link)
      values (v_host, 'charge_request_on_the_way', true, v_driver || ' בדרך אליך',
        v_station || ': הגעה בעוד ' || new.trip_eta_minutes || ' דק׳.', v_host_link);
    when 'done' then
      insert into public.notifications (user_id, type, important, title, body, link)
      values (new.driver_id, 'charge_request_done', false, 'הטעינה הסתיימה', v_station, v_driver_link);
    when 'cancelled' then
      insert into public.notifications (user_id, type, important, title, body, link)
      values (v_host, 'charge_request_cancelled', true, 'הבקשה של ' || v_driver || ' בוטלה', v_station, v_host_link);
    when 'expired' then
      if old.status = 'waiting' then
        insert into public.notifications (user_id, type, important, title, body, link)
        values (new.driver_id, 'charge_request_expired', true, 'הבקשה פגה',
          v_station || ': עברו שעתיים בתור בלי אישור. אפשר לבקש שוב.', v_driver_link);
      else
        insert into public.notifications (user_id, type, important, title, body, link)
        values (new.driver_id, 'charge_request_expired', true, 'חלון ההגעה עבר', v_station || '. אפשר לבקש שוב.', v_driver_link);
      end if;
    when 'no_show' then
      insert into public.notifications (user_id, type, important, title, body, link)
      values (new.driver_id, 'charge_request_no_show', true, 'הבקשה נסגרה: לא הגעת לעמדה',
        v_station || '. אם זו טעות, אפשר לכתוב לבעלים בצ׳אט או לבקש שוב.', v_driver_link);
      insert into public.notifications (user_id, type, important, title, body, link)
      values (v_host, 'charge_request_no_show', false, v_driver || ' לא הגיע/ה', v_station || ': הבקשה נסגרה.', v_host_link);
    else
      null;
  end case;
  return new;
end;
$$;

-- ---------- Runs every minute ----------
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'expire-requests';
    perform cron.schedule('expire-requests', '* * * * *', 'select public.expire_stale_requests()');
  end if;
end $$;

-- An approved driver may now be waiting for the previous charge to end: a clearer message.
create or replace function public.start_trip(p_id uuid, p_eta integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.charge_requests := public.lock_request(p_id, 'driver');
begin
  if r.status <> 'confirmed' then
    raise exception 'קודם מאשרים את הפרטים ואת חלון ההגעה';
  end if;
  if public.station_is_busy(r.station_id) then
    raise exception 'הנהג/ת הקודם/ת עדיין בעמדה. נשלח לך עדכון כשהיא תתפנה.';
  end if;
  update public.charge_requests
  set status = 'on_the_way', trip_eta_minutes = greatest(0, least(p_eta, 600)), trip_started_at = now(), updated_at = now()
  where id = p_id;
end;
$$;
