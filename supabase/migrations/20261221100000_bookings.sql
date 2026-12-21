-- הזמנות, תור והנחיות הספק (US-29 עד US-39, US-42, US-49, US-58 עד US-61, US-65, US-102 עד US-110, US-118).
-- התהליך: זמן פנוי מאושר מיד -> נחשפים כתובת וטלפון -> "הגעתי" -> "סיימתי". הספק לא מאשר, אלא קובע הנחיות מראש.
-- תור = בקשות לזמן תפוס. כשהזמן מתפנה, הראשון בתור לפי הנחיות הספק מאושר אוטומטית.
-- כל הכללים נאכפים כאן ולא במסכים. רק לעמדות של מארחים, לא לעמדות ציבוריות.

create extension if not exists btree_gist with schema extensions;

-- ---------- הנחיות הספק לכל עמדה ----------
-- open_days ריק = הספק עוד לא הגדיר שעות, והעמדה סגורה.
-- shortcut: אותן שעות בכל הימים שנבחרו ובלי שעות שחוצות חצות; טבלת availability_rules אם יצטרכו שעות שונות לכל יום.
alter table public.stations
  add column open_days smallint[] check (  -- 0 = ראשון, 6 = שבת
    cardinality(open_days) between 1 and 7 and open_days <@ array[0, 1, 2, 3, 4, 5, 6]::smallint[]
  ),
  add column open_from time not null default '08:00' check (extract(epoch from open_from)::int % 1800 = 0),
  add column open_to time not null default '22:00' check (extract(epoch from open_to)::int % 1800 = 0),
  add column max_minutes integer not null default 240 check (max_minutes between 30 and 720 and max_minutes % 30 = 0),
  -- כמה חשובה הקרבה של הנהג, באחוזים. השאר: טעינה קצרה.
  add column distance_weight integer not null default 55 check (distance_weight between 0 and 100),
  add constraint open_hours_in_order check (open_from < open_to);

grant update (open_days, open_from, open_to, max_minutes, distance_weight) on public.stations to authenticated;

-- ---------- הזמנות ----------
create table public.bookings (
  id uuid primary key default gen_random_uuid(),
  station_id uuid not null references public.stations (id) on delete cascade,
  driver_id uuid not null references public.profiles (id) on delete cascade,
  period tstzrange not null,
  minutes integer not null,
  total_price numeric(8, 2) not null,   -- מחושב כאן, לא באפליקציה
  distance_km double precision not null, -- רק המרחק נשמר, לא המיקום של הנהג
  note text check (char_length(note) <= 300),
  status text not null default 'pending'
    check (status in ('pending', 'approved', 'rejected', 'cancelled', 'arrived', 'completed')),
  created_at timestamptz not null default now(),
  arrive_by timestamptz,                 -- עד מתי לסמן "הגעתי". אחר כך המקום עובר לבא בתור, אם יש
  extension_asked boolean not null default false,
  arrived_at timestamptz,
  finished_at timestamptz,
  -- רכב אחד בעמדה, ועמדה אחת לנהג, גם אם שתי הזמנות מגיעות באותה שנייה.
  constraint one_car_per_station exclude using gist (station_id with =, period with &&) where (status in ('approved', 'arrived')),
  constraint one_station_per_driver exclude using gist (driver_id with =, period with &&) where (status in ('approved', 'arrived'))
);

create index bookings_station_idx on public.bookings (station_id, status);
create index bookings_driver_idx on public.bookings (driver_id, status);

-- אין גישה ישירה לטבלה: קוראים ומשנים רק דרך הפונקציות למטה.
alter table public.bookings enable row level security;
revoke all on public.bookings from anon, authenticated;

-- ---------- פונקציות עזר (פנימיות) ----------
create function public.km_between(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision
language sql
immutable
set search_path = ''
as $$
  select 6371 * 2 * asin(least(1, sqrt(
    power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2)
  )));
$$;

-- המקום היחיד שמחליט אם עמדה פנויה: free, busy או closed.
create function public.station_state(p_station uuid, p_start timestamptz, p_end timestamptz)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when s.status <> 'active' or s.open_days is null
      or not (extract(dow from l.start_at)::smallint = any (s.open_days))
      or l.start_at::time < s.open_from
      or l.end_at > l.start_at::date + s.open_to then 'closed'
    when exists (
      select 1 from public.bookings b
      where b.station_id = s.id and b.status in ('approved', 'arrived') and b.period && tstzrange(p_start, p_end)
    ) then 'busy'
    else 'free'
  end
  from public.stations s,
    lateral (select p_start at time zone 'Asia/Jerusalem' as start_at, p_end at time zone 'Asia/Jerusalem' as end_at) l
  where s.id = p_station;
$$;

-- הציון בתור, 0 עד 100. קרוב יותר וקצר יותר = גבוה יותר. 30 ק"מ ומעלה = 0 על קרבה.
create function public.booking_score(b public.bookings)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select round(
    s.distance_weight * greatest(0, 1 - b.distance_km / 30)
    + (100 - s.distance_weight) * greatest(0, 1 - b.minutes::double precision / s.max_minutes)
  )::integer
  from public.stations s where s.id = b.station_id;
$$;

create function public.notify_user(p_user uuid, p_type text, p_title text, p_body text, p_link text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notifications (user_id, type, important, title, body, link)
  values (p_user, p_type, true, p_title, p_body, p_link);
$$;

-- "חניה ברמות, 21/12 17:00"
create function public.booking_label(b public.bookings)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select s.name || ', ' || to_char(lower(b.period) at time zone 'Asia/Jerusalem', 'DD/MM HH24:MI')
  from public.stations s where s.id = b.station_id;
$$;

revoke execute on function public.km_between(double precision, double precision, double precision, double precision) from public, anon, authenticated;
revoke execute on function public.station_state(uuid, timestamptz, timestamptz) from public, anon, authenticated;
revoke execute on function public.booking_score(public.bookings) from public, anon, authenticated;
revoke execute on function public.notify_user(uuid, text, text, text, text) from public, anon, authenticated;
revoke execute on function public.booking_label(public.bookings) from public, anon, authenticated;

-- ---------- אישור וקידום התור, אוטומטיים (פנימי) ----------
-- מאשר בקשה אחת. false = הזמן נתפס, או שלנהג כבר יש עמדה באותו זמן.
create function public.confirm_booking(p_id uuid, p_from_queue boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
begin
  begin
    update public.bookings set status = 'approved', arrive_by = greatest(lower(period), now()) + interval '15 minutes'
    where id = p_id and status = 'pending' returning * into b;
  exception when exclusion_violation then
    return false;
  end;
  if b.id is null then return false; end if;

  -- הנהג קיבל עמדה: הוא יוצא מהתורים האחרים באותו זמן, כדי שלא יתפוס כמה.
  update public.bookings set status = 'cancelled'
  where driver_id = b.driver_id and status = 'pending' and period && b.period;

  if p_from_queue then
    perform public.notify_user(b.driver_id, 'booking_approved', 'התפנה מקום והוא שלך', public.booking_label(b) || '. הכתובת והטלפון מחכים לך.', '/bookings');
  end if;
  perform public.notify_user(s.host_id, 'booking_new', 'הזמנה חדשה לעמדה שלך', p.full_name || ' · ' || public.booking_label(b), '/hosting')
  from public.stations s, public.profiles p where s.id = b.station_id and p.id = b.driver_id;
  return true;
end;
$$;

-- עובר על התור לפי הציון ומכניס כל מי שהזמן שלו פנוי.
create function public.promote_queue(p_station uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
  v_start timestamptz;
begin
  -- אותה נעילה כמו ב-create_booking: מי שנכנס לתור בדיוק כשהעמדה מתפנה לא נשאר תקוע בו.
  perform 1 from public.stations where id = p_station for no key update;
  if not found then return; end if;

  for b in
    select * from public.bookings x
    where x.station_id = p_station and x.status = 'pending' and upper(x.period) > now() + interval '15 minutes'
    order by public.booking_score(x) desc, x.created_at, x.id
  loop
    -- חלק מהזמן כבר עבר? ההזמנה מתחילה מחצי השעה הנוכחית, והמחיר בהתאם.
    v_start := greatest(lower(b.period), date_bin('30 minutes', now(), '2000-01-01 00:00+00'));
    if public.station_state(p_station, v_start, upper(b.period)) = 'free' and public.confirm_booking(b.id, true) then
      update public.bookings x set
        period = tstzrange(v_start, upper(b.period)),
        minutes = extract(epoch from upper(b.period) - v_start)::integer / 60,
        total_price = round(b.total_price * extract(epoch from upper(b.period) - v_start)::numeric / 60 / b.minutes, 2)
      where x.id = b.id;
    end if;
  end loop;
end;
$$;

-- כל דרך שבה עמדה מתפנה (סיום, ביטול, מחיקת חשבון) מקדמת את התור.
create function public.on_booking_released()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status in ('approved', 'arrived') and (tg_op = 'DELETE' or new.status not in ('approved', 'arrived')) then
    perform public.promote_queue(old.station_id);
  end if;
  return null;
end;
$$;

create trigger booking_released after update of status or delete on public.bookings
  for each row execute function public.on_booking_released();

-- נהג שלא סימן הגעה בזמן מפנה את המקום, רק אם מישהו בתור יכול להיכנס במקומו.
create function public.release_no_shows()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
begin
  for b in
    select * from public.bookings x
    where x.status = 'approved' and x.arrive_by <= now() and upper(x.period) > now()
      and exists (
        select 1 from public.bookings w
        where w.station_id = x.station_id and w.status = 'pending' and w.period && x.period and upper(w.period) > now() + interval '15 minutes'
          and not exists (
            select 1 from public.bookings o
            where o.station_id = x.station_id and o.id <> x.id and o.status in ('approved', 'arrived') and o.period && w.period
          )
      )
    for update skip locked
  loop
    update public.bookings set status = 'cancelled' where id = b.id;
    perform public.notify_user(b.driver_id, 'booking_cancelled', 'המקום עבר לבא בתור', public.booking_label(b) || '. לא סימנת הגעה בזמן.', '/bookings');
    perform public.notify_user(s.host_id, 'booking_cancelled', 'הנהג לא הגיע והמקום עבר לבא בתור', public.booking_label(b), '/hosting')
    from public.stations s where s.id = b.station_id;
  end loop;
end;
$$;

-- רץ כל דקה ב-Supabase. במסד הבדיקה אין pg_cron, ושם קוראים לפונקציה ישירות.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('release-no-shows', '* * * * *', 'select public.release_no_shows()');
  end if;
end $$;

revoke execute on function public.release_no_shows() from public, anon, authenticated;
revoke execute on function public.confirm_booking(uuid, boolean) from public, anon, authenticated;
revoke execute on function public.promote_queue(uuid) from public, anon, authenticated;
revoke execute on function public.on_booking_released() from public, anon, authenticated;

-- ---------- עמדות ביתיות קרובות ----------
-- המרחק מחושב מהנקודה המעוגלת, כדי שאי אפשר יהיה לגלות ממנו את הכתובת.
-- המצב הוא לחצי השעה הנוכחית. לעמדה לא פנויה מוחזר גם מתי היא מתפנה, עד שבוע קדימה.
create function public.nearby_host_stations(p_lat double precision, p_lng double precision, radius_km double precision)
returns table (
  id uuid, name text, area text, connector_type text, power_kw numeric, price_per_hour numeric,
  lat double precision, lng double precision, distance_km double precision, state text, next_free_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select t.id, t.name, t.area, t.connector_type, t.power_kw, t.price_per_hour, t.approx_lat, t.approx_lng, t.km, t.state,
    case when t.state <> 'free' and t.open_days is not null then (
      select g from generate_series(t.slot, t.slot + interval '7 days', interval '30 minutes') g
      where public.station_state(t.id, g, g + interval '30 minutes') = 'free'
      order by g limit 1
    ) end
  from (
    select s.*, n.slot,
      public.km_between(p_lat, p_lng, s.approx_lat, s.approx_lng) as km,
      public.station_state(s.id, n.slot, n.slot + interval '30 minutes') as state
    from public.stations s, (select date_bin('30 minutes', now(), '2000-01-01 00:00+00') as slot) n
    where s.status = 'active' and s.host_id <> auth.uid()
  ) t
  where t.km <= radius_km
  order by t.km;
$$;

-- חצאי השעות של יום אחד, לטופס הבקשה: פנוי או תפוס. יום סגור מחזיר רשימה ריקה.
create function public.station_slots(p_station uuid, p_day date)
returns table (starts_at timestamptz, state text)
language sql
stable
security definer
set search_path = ''
as $$
  select g, public.station_state(s.id, g, g + interval '30 minutes')
  from public.stations s,
    generate_series(
      (p_day + s.open_from) at time zone 'Asia/Jerusalem',
      (p_day + s.open_to) at time zone 'Asia/Jerusalem' - interval '30 minutes',
      interval '30 minutes'
    ) g
  where s.id = p_station and s.status = 'active'
    and extract(dow from p_day)::smallint = any (s.open_days)
    and g > now() - interval '30 minutes' and g < now() + interval '14 days'
  order by g;
$$;

-- ---------- הזמנה, או כניסה לתור ----------
-- הודעות השגיאה כאן בעברית, והאפליקציה מציגה אותן כמו שהן (P0001).
create function public.create_booking(
  p_station uuid, p_start timestamptz, p_minutes integer, p_lat double precision, p_lng double precision, p_note text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
  st public.stations;
  loc public.station_locations;
  v_period tstzrange;
  v_state text;
  b public.bookings;
begin
  -- הנעילה מעבירה את הבקשות של אותו נהג אחת אחרי השנייה, גם אם נשלחו מכמה חלונות יחד.
  select * into me from public.profiles where id = auth.uid() for no key update;
  if not found then raise exception 'צריך להתחבר.'; end if;
  if not me.identity_verified then raise exception 'כדי להזמין עמדה ביתית צריך קודם לאמת זהות.'; end if;
  if char_length(regexp_replace(coalesce(me.phone, ''), '\D', '', 'g')) < 9 then
    raise exception 'הוסיפו מספר טלפון, כדי שהמארח יוכל ליצור קשר אחרי האישור.';
  end if;

  select * into st from public.stations where id = p_station and status = 'active' for no key update;
  if not found then raise exception 'העמדה לא זמינה.'; end if;
  if st.host_id = me.id then raise exception 'אי אפשר להזמין עמדה שלך.'; end if;
  if (select char_length(regexp_replace(coalesce(phone, ''), '\D', '', 'g')) from public.profiles where id = st.host_id) < 9 then
    raise exception 'המארח עוד לא הוסיף טלפון ליצירת קשר, ולכן אי אפשר להזמין את העמדה.';
  end if;
  select * into loc from public.station_locations where station_id = st.id;

  if p_lat is null or p_lng is null or not (p_lat between -90 and 90 and p_lng between -180 and 180) then
    raise exception 'צריך את המיקום שלכם כדי לשלוח בקשה.';
  end if;
  if p_minutes is null or p_minutes < 30 or p_minutes % 30 <> 0 or p_minutes > st.max_minutes then
    raise exception 'משך הטעינה צריך להיות בין 30 ל-% דקות.', st.max_minutes;
  end if;
  if p_start is null or date_bin('30 minutes', p_start, '2000-01-01 00:00+00') <> p_start
    or p_start <= now() - interval '30 minutes' or p_start > now() + interval '14 days' then
    raise exception 'בחרו שעה תקינה, עד שבועיים קדימה.';
  end if;

  v_period := tstzrange(p_start, p_start + make_interval(mins => p_minutes));
  v_state := public.station_state(st.id, lower(v_period), upper(v_period));
  if v_state = 'closed' then
    raise exception 'העמדה סגורה בחלק מהזמן שבחרתם.';
  end if;

  if exists (select 1 from public.bookings x where x.driver_id = me.id and x.status in ('approved', 'arrived') and x.period && v_period) then
    raise exception 'כבר יש לכם הזמנה מאושרת בזמן הזה.';
  end if;
  if v_state = 'busy' then
    if exists (select 1 from public.bookings x where x.driver_id = me.id and x.station_id = st.id and x.status = 'pending' and x.period && v_period) then
      raise exception 'אתם כבר בתור לעמדה הזו בזמן הזה.';
    end if;
    if (select count(*) from public.bookings x where x.driver_id = me.id and x.status = 'pending' and x.period && v_period) >= 3 then
      raise exception 'אפשר לחכות בעד 3 תורים לאותו זמן. צאו מאחד כדי להיכנס לחדש.';
    end if;
  end if;

  -- shortcut: המיקום מגיע מהטלפון של הנהג ואפשר לזייף אותו; לבדוק שוב ב"הגעתי" אם ינצלו את זה לרעה.
  insert into public.bookings (station_id, driver_id, period, minutes, total_price, distance_km, note)
  values (st.id, me.id, v_period, p_minutes, st.price_per_hour * p_minutes / 60,
          public.km_between(p_lat, p_lng, loc.lat, loc.lng), nullif(trim(p_note), ''))
  returning * into b;

  -- נכשל רק אם באותו רגע התפנה לנהג מקום בתור אחר.
  if v_state = 'free' and not public.confirm_booking(b.id, false) then
    raise exception 'כבר יש לכם הזמנה מאושרת בזמן הזה.';
  end if;
  return b.id;
end;
$$;

-- ---------- הספק מוציא נהג מהתור ----------
create function public.reject_booking(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
begin
  update public.bookings x set status = 'rejected'
  from public.stations s
  where x.id = p_id and s.id = x.station_id and s.host_id = auth.uid() and x.status = 'pending' and upper(x.period) > now()
  returning x.* into b;
  if not found then raise exception 'הבקשה כבר לא בתור.'; end if;
  perform public.notify_user(b.driver_id, 'booking_rejected', 'המארח הוציא אותך מהתור', public.booking_label(b), '/bookings');
end;
$$;

-- ---------- ביטול ----------
-- הנהג מבטל בקשה או הזמנה; הספק מבטל הזמנה מאושרת (גם כשהנהג לא הגיע).
create function public.cancel_booking(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
  v_host uuid;
begin
  select * into b from public.bookings where id = p_id for update;
  select host_id into v_host from public.stations where id = b.station_id;
  if b.id is null or auth.uid() is null or auth.uid() not in (b.driver_id, v_host) then raise exception 'ההזמנה לא נמצאה.'; end if;
  if not (b.status = 'approved' or (b.status = 'pending' and auth.uid() = b.driver_id)) or upper(b.period) <= now() then
    raise exception 'אי אפשר לבטל את ההזמנה הזו.';
  end if;

  update public.bookings set status = 'cancelled' where id = b.id;
  if b.status = 'pending' then return; end if;

  if auth.uid() = v_host then
    perform public.notify_user(b.driver_id, 'booking_cancelled', 'המארח ביטל את ההזמנה', public.booking_label(b), '/bookings');
  else
    perform public.notify_user(v_host, 'booking_cancelled', 'הנהג ביטל את ההזמנה', public.booking_label(b), '/hosting');
  end if;
end;
$$;

-- ---------- הגעה וסיום ----------
create function public.arrive_booking(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
begin
  update public.bookings set status = 'arrived', arrived_at = now()
  where id = p_id and driver_id = auth.uid() and status = 'approved'
    and now() >= lower(period) - interval '15 minutes' and now() < upper(period)
  returning * into b;
  if not found then raise exception 'אפשר לסמן הגעה מ-15 דקות לפני השעה שאושרה ועד סופה.'; end if;
  perform public.notify_user(s.host_id, 'booking_arrived', 'הנהג הגיע', public.booking_label(b), '/hosting')
  from public.stations s where s.id = b.station_id;
end;
$$;

-- הנהג מאחר ומבקש הארכה. עד שהמארח נותן אותה, המועד לא משתנה.
create function public.ask_extension(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
begin
  update public.bookings set extension_asked = true
  where id = p_id and driver_id = auth.uid() and status = 'approved' and not extension_asked and upper(period) > now()
  returning * into b;
  if not found then raise exception 'אי אפשר לבקש הארכה להזמנה הזו.'; end if;
  perform public.notify_user(s.host_id, 'booking_late', p.full_name || ' מאחר ומבקש/ת עוד 15 דקות', public.booking_label(b), '/hosting')
  from public.stations s, public.profiles p where s.id = b.station_id and p.id = b.driver_id;
end;
$$;

-- המארח נותן עוד 15 דקות, גם אם הנהג עדכן אותו בטלפון ולא באפליקציה.
create function public.grant_extension(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
begin
  update public.bookings x
  set arrive_by = least(greatest(x.arrive_by, now()) + interval '15 minutes', upper(x.period)), extension_asked = false
  from public.stations s
  where x.id = p_id and s.id = x.station_id and s.host_id = auth.uid() and x.status = 'approved' and upper(x.period) > now()
  returning x.* into b;
  if not found then raise exception 'אי אפשר לתת הארכה להזמנה הזו.'; end if;
  perform public.notify_user(b.driver_id, 'booking_extended', 'קיבלת הארכה',
    'המקום שמור לך עד ' || to_char(b.arrive_by at time zone 'Asia/Jerusalem', 'HH24:MI') || '. ' || public.booking_label(b), '/bookings');
end;
$$;

create function public.finish_booking(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  b public.bookings;
  v_host uuid;
begin
  update public.bookings x set status = 'completed', finished_at = now()
  from public.stations s
  where x.id = p_id and s.id = x.station_id and x.status = 'arrived' and auth.uid() in (x.driver_id, s.host_id)
  returning x.* into b;
  if not found then raise exception 'אפשר לסיים רק טעינה שהתחילה.'; end if;
  select host_id into v_host from public.stations where id = b.station_id;
  perform public.notify_user(
    case when auth.uid() = v_host then b.driver_id else v_host end, 'booking_completed', 'הטעינה הסתיימה', public.booking_label(b),
    case when auth.uid() = v_host then '/bookings' else '/hosting' end);
end;
$$;

-- ---------- הרשימות: ההזמנות שלי, או הבקשות לעמדות שלי ----------
-- כתובת, מיקום וטלפון חוזרים רק כשההזמנה מאושרת ועוד לא נגמרה. מרחק וציון חוזרים רק לספק.
create function public.list_bookings(p_as_host boolean)
returns table (
  id uuid, station_id uuid, station_name text, area text, starts_at timestamptz, ends_at timestamptz, minutes integer,
  total_price numeric, note text, status text, person_name text, person_phone text,
  address text, lat double precision, lng double precision,
  distance_km double precision, score integer, queue_place integer,
  arrive_by timestamptz, extension_asked boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select b.id, s.id, s.name, s.area, lower(b.period), upper(b.period), b.minutes, b.total_price, b.note, v.status,
    p.full_name,
    case when v.open then p.phone end,
    case when v.open then l.address end,
    case when v.open then l.lat end,
    case when v.open then l.lng end,
    case when p_as_host then b.distance_km end,
    case when p_as_host then public.booking_score(b) end,
    -- המקום בתור מבין הבקשות שמתחרות על אותו זמן. בציון שווה, מי ששלח קודם.
    case when v.status = 'pending' then 1 + (
      select count(*)::integer from public.bookings o
      where o.station_id = b.station_id and o.status = 'pending' and o.id <> b.id and o.period && b.period and upper(o.period) > now()
        and (-public.booking_score(o), o.created_at, o.id) < (-public.booking_score(b), b.created_at, b.id)
    ) end,
    b.arrive_by, b.extension_asked
  from public.bookings b
  join public.stations s on s.id = b.station_id
  join public.profiles p on p.id = case when p_as_host then b.driver_id else s.host_id end
  left join public.station_locations l on l.station_id = s.id,
  lateral (
    select
      case when upper(b.period) > now() then b.status
        when b.status in ('pending', 'approved') then 'expired'  -- לא התפנה מקום, או שהנהג לא הגיע
        when b.status = 'arrived' then 'completed'
        else b.status end as status,
      b.status in ('approved', 'arrived') and upper(b.period) > now() as open
  ) v
  where case when p_as_host then s.host_id else b.driver_id end = auth.uid()
  order by lower(b.period) desc
  limit 200;
$$;

-- ---------- הרשאות ----------
do $$
declare f text;
begin
  foreach f in array array[
    'nearby_host_stations(double precision, double precision, double precision)',
    'station_slots(uuid, date)',
    'create_booking(uuid, timestamptz, integer, double precision, double precision, text)',
    'reject_booking(uuid)', 'cancel_booking(uuid)', 'arrive_booking(uuid)', 'finish_booking(uuid)',
    'ask_extension(uuid)', 'grant_extension(uuid)',
    'list_bookings(boolean)'
  ] loop
    execute 'revoke execute on function public.' || f || ' from public, anon';
    execute 'grant execute on function public.' || f || ' to authenticated';
  end loop;
end $$;
