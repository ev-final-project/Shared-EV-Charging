-- Charging history for both sides: a driver can look back at where they charged (address, owner, form,
-- times), e.g. after forgetting something there; an owner can look back at who charged and when,
-- e.g. if something happened during a charge.
-- 1. Each status change is stamped with its time.
-- 2. my_charge_history(as_host): the list. charge_details(id): everything about one request, for its two sides only.

alter table public.charge_requests
  add column approved_at timestamptz,
  add column confirmed_at timestamptz,
  add column charging_at timestamptz,   -- the driver arrived ("הגעתי") or the owner marked it
  add column finished_at timestamptz,
  add column ended_at timestamptz;      -- rejected, cancelled or expired

-- Requests that finished before this migration: the last update is the best we have.
update public.charge_requests set finished_at = updated_at where status = 'done' and finished_at is null;
update public.charge_requests set ended_at = updated_at where status in ('rejected', 'cancelled', 'expired') and ended_at is null;

create function public.stamp_request_status()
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
      when 'rejected', 'cancelled', 'expired' then new.ended_at := now();
      else null;
    end case;
  end if;
  return new;
end;
$$;

create trigger stamp_request_status
  before update of status on public.charge_requests
  for each row execute function public.stamp_request_status();

-- ---------- The list ----------
-- as_host = false: my requests as a driver. as_host = true: requests to my stations.
create function public.my_charge_history(p_as_host boolean)
returns table (
  id uuid,
  status text,
  created_at timestamptz,
  station_name text,
  other_name text,
  minutes_requested integer,
  window_start timestamptz,
  window_end timestamptz,
  charging_at timestamptz,
  finished_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.status, r.created_at, s.name,
    case when p_as_host then dp.full_name else split_part(hp.full_name, ' ', 1) end,
    r.minutes_requested, r.window_start, r.window_end, r.charging_at, r.finished_at
  from public.charge_requests r
  join public.stations s on s.id = r.station_id
  left join public.profiles dp on dp.id = r.driver_id
  left join public.profiles hp on hp.id = s.host_id
  where case when p_as_host then s.host_id = auth.uid() else r.driver_id = auth.uid() end
  order by r.created_at desc
  limit 200;
$$;

-- ---------- One request ----------
-- The exact address, the other side's phone and the owner's form are shown only if the driver actually
-- set out (trip started), as during the charge. A request that was only asked for and then rejected or
-- cancelled shows neither.
create function public.charge_details(p_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  r public.charge_requests;
  s public.stations;
  v_role text;
  v_met boolean;
  v_other public.profiles;
  v_loc public.station_locations;
  v_answers jsonb;
begin
  select * into r from public.charge_requests where id = p_id;
  if not found then
    raise exception 'הבקשה לא נמצאה';
  end if;
  select * into s from public.stations where id = r.station_id;

  if r.driver_id = auth.uid() then
    v_role := 'driver';
  elsif s.host_id = auth.uid() then
    v_role := 'host';
  elsif public.is_admin() then
    v_role := 'admin';
  else
    raise exception 'הבקשה לא נמצאה';
  end if;

  v_met := r.trip_started_at is not null or r.charging_at is not null or r.status in ('on_the_way', 'charging', 'done');

  select * into v_other from public.profiles
  where id = case when v_role = 'driver' then s.host_id else r.driver_id end;

  if v_met or v_role <> 'driver' then
    select * into v_loc from public.station_locations where station_id = s.id;
  end if;

  if v_met and v_role = 'driver' then
    select coalesce(jsonb_agg(jsonb_build_object('question', q.text, 'answer', a.answer_text, 'photo', a.photo_path is not null) order by q.sort), '[]')
    into v_answers
    from public.station_form_answers a
    join public.host_form_questions q on q.id = a.question_id
    where a.station_id = s.id;
  end if;

  return jsonb_build_object(
    'id', r.id,
    'role', v_role,
    'status', r.status,
    'minutes_requested', r.minutes_requested,
    'eta_minutes', r.eta_minutes,
    'distance_km', r.distance_km,
    'window_start', r.window_start,
    'window_end', r.window_end,
    'created_at', r.created_at,
    'approved_at', r.approved_at,
    'confirmed_at', r.confirmed_at,
    'trip_started_at', r.trip_started_at,
    'trip_eta_minutes', r.trip_eta_minutes,
    'charging_at', r.charging_at,
    'finished_at', r.finished_at,
    'ended_at', r.ended_at,
    'station', jsonb_build_object(
      'id', s.id, 'name', s.name, 'area', s.area, 'connector_type', s.connector_type,
      'power_kw', s.power_kw, 'price_per_hour', s.price_per_hour
    ),
    'address', v_loc.address,
    'lat', v_loc.lat,
    'lng', v_loc.lng,
    'other_role', case when v_role = 'driver' then 'host' else 'driver' end,
    'other_name', case when v_role = 'host' then v_other.full_name else split_part(v_other.full_name, ' ', 1) end,
    'other_phone', case when v_met then v_other.phone end,
    'answers', coalesce(v_answers, '[]'::jsonb),
    'messages', (select count(*) from public.request_messages m where m.request_id = r.id)
  );
end;
$$;

revoke execute on function public.my_charge_history(boolean) from public, anon;
revoke execute on function public.charge_details(uuid) from public, anon;
grant execute on function public.my_charge_history(boolean) to authenticated;
grant execute on function public.charge_details(uuid) to authenticated;
