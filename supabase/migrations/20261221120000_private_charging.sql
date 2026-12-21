-- שלב 7.5: טעינה בעמדה פרטית (US-103 עד US-112, ובנוסף שעות, פתיחה/סגירה ידנית, טופס הבעלים וחלון הגעה).
-- התהליך: הנהג מבקש -> בתור -> הבעלים מאשר עם חלון הגעה -> הנהג מאשר את הטופס והחלון -> יוצא לדרך -> טעינה -> סיום.
-- כל מעבר סטטוס עובר רק בפונקציות כאן, שבודקות מי מבקש. האפליקציה לא כותבת ישירות לטבלת הבקשות.
-- כל השעות לפי שעון ישראל.

-- ---------- כתובת מ-Google ----------
-- מעכשיו הכתובת נבחרת מההצעות של Google, ונשמר המזהה שלה. שורות ישנות בלי מזהה נשארות (not valid).
alter table public.station_locations add column place_id text;
alter table public.station_locations
  add constraint location_from_google check (place_id is not null and char_length(place_id) <= 300) not valid;
grant update (place_id) on public.station_locations to authenticated;

-- ---------- פתיחה וסגירה ----------
-- auto: לפי השעות הקבועות. open / closed: הבעלים פתח או סגר ידנית. משתנה רק ב-set_station_manual_state.
alter table public.stations
  add column manual_state text not null default 'auto' check (manual_state in ('auto', 'open', 'closed'));

-- שעות קבועות: טווח אחד לכל יום בשבוע (0 = ראשון).
create table public.station_hours (
  station_id uuid not null references public.stations (id) on delete cascade,
  weekday smallint not null check (weekday between 0 and 6),
  opens time not null,
  closes time not null,
  primary key (station_id, weekday),
  check (closes > opens)
);

alter table public.station_hours enable row level security;

revoke all on public.station_hours from anon, authenticated;
grant select, insert, update, delete on public.station_hours to authenticated;

create policy "Hours are visible with their station"
  on public.station_hours for select
  to authenticated
  using (exists (select 1 from public.stations s where s.id = station_id));

create policy "Hosts manage the hours of their own stations"
  on public.station_hours for all
  to authenticated
  using (exists (select 1 from public.stations s where s.id = station_id and s.host_id = auth.uid()))
  with check (exists (select 1 from public.stations s where s.id = station_id and s.host_id = auth.uid()));

-- ---------- טופס הבעלים ----------
-- האדמין קובע את השאלות. הבעלים עונה פעם אחת לכל עמדה, והנהג רואה את התשובות אחרי שאושר.
create table public.host_form_questions (
  id uuid primary key default gen_random_uuid(),
  text text not null check (char_length(trim(text)) between 2 and 300),
  kind text not null default 'text' check (kind in ('text', 'photo')),
  required boolean not null default false,
  sort integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.host_form_questions enable row level security;

revoke all on public.host_form_questions from anon, authenticated;
grant select on public.host_form_questions to authenticated;
grant insert (text, kind, required, sort, active) on public.host_form_questions to authenticated;
grant update (text, kind, required, sort, active) on public.host_form_questions to authenticated;

create policy "Everyone signed in reads the questions"
  on public.host_form_questions for select
  to authenticated
  using (true);

create policy "Admins add questions"
  on public.host_form_questions for insert
  to authenticated
  with check (public.is_admin());

create policy "Admins edit questions"
  on public.host_form_questions for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- שאלות התחלה. האדמין יכול לערוך, להוסיף ולהשבית.
insert into public.host_form_questions (text, kind, required, sort) values
  ('איפה לחנות?', 'text', true, 1),
  ('איך מגיעים לעמדה? (שער, קוד, קומה)', 'text', true, 2),
  ('תמונה של העמדה ושל מקום החניה', 'photo', false, 3);

-- תשובות: טקסט, תמונה, או שניהם.
create table public.station_form_answers (
  station_id uuid not null references public.stations (id) on delete cascade,
  question_id uuid not null references public.host_form_questions (id) on delete cascade,
  answer_text text check (char_length(answer_text) <= 1000),
  photo_path text check (char_length(photo_path) <= 300),
  updated_at timestamptz not null default now(),
  primary key (station_id, question_id),
  check (nullif(trim(answer_text), '') is not null or photo_path is not null)
);

alter table public.station_form_answers enable row level security;

-- ---------- בקשות טעינה ----------
create table public.charge_requests (
  id uuid primary key default gen_random_uuid(),
  station_id uuid not null references public.stations (id) on delete cascade,
  driver_id uuid not null references public.profiles (id) on delete cascade,
  minutes_requested integer not null check (minutes_requested between 5 and 600),
  -- זמן ההגעה והמרחק בכביש לפי Google, ברגע הבקשה. מיקום הנהג עצמו לא נשמר.
  eta_minutes integer not null check (eta_minutes between 0 and 600),
  distance_km numeric(6, 2) not null check (distance_km >= 0),
  status text not null default 'waiting' check (status in (
    'waiting',      -- בתור, מחכה לבעלים
    'approved',     -- הבעלים קבע חלון הגעה
    'confirmed',    -- הנהג אישר את הטופס ואת החלון
    'on_the_way',   -- הנהג יצא לדרך
    'charging',     -- הבעלים סימן שהנהג הגיע ומטעין
    'done',
    'rejected',
    'cancelled',
    'expired'       -- חלון ההגעה עבר בלי שהנהג יצא
  )),
  window_start timestamptz,
  window_end timestamptz,
  trip_eta_minutes integer check (trip_eta_minutes between 0 and 600),
  trip_started_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    status not in ('approved', 'confirmed', 'on_the_way', 'charging', 'done')
    or (window_start is not null and window_end > window_start)
  )
);

create index charge_requests_station_idx on public.charge_requests (station_id, status);

-- לכל נהג בקשה פעילה אחת בכל רגע.
create unique index one_active_request_per_driver
  on public.charge_requests (driver_id)
  where status in ('waiting', 'approved', 'confirmed', 'on_the_way', 'charging');

alter table public.charge_requests enable row level security;

revoke all on public.charge_requests from anon, authenticated;
grant select on public.charge_requests to authenticated;

create policy "Drivers see their requests, hosts see requests to their stations"
  on public.charge_requests for select
  to authenticated
  using (
    driver_id = auth.uid()
    or public.is_admin()
    or exists (select 1 from public.stations s where s.id = station_id and s.host_id = auth.uid())
  );

alter publication supabase_realtime add table public.charge_requests;

-- נהג עם בקשה מאושרת (ומעלה) לעמדה. רק הוא רואה את הכתובת המדויקת ואת הטופס.
create function public.is_approved_driver(p_station uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.charge_requests r
    where r.station_id = p_station
      and r.driver_id = auth.uid()
      and r.status in ('approved', 'confirmed', 'on_the_way', 'charging')
  );
$$;

revoke execute on function public.is_approved_driver(uuid) from public, anon;
grant execute on function public.is_approved_driver(uuid) to authenticated;

-- ---------- הרשאות לטופס ולכתובת ----------
revoke all on public.station_form_answers from anon, authenticated;
grant select, insert, update, delete on public.station_form_answers to authenticated;

create policy "Owner, admins and approved drivers read the answers"
  on public.station_form_answers for select
  to authenticated
  using (
    public.is_admin()
    or public.is_approved_driver(station_id)
    or exists (select 1 from public.stations s where s.id = station_id and s.host_id = auth.uid())
  );

create policy "Hosts answer for their own stations"
  on public.station_form_answers for all
  to authenticated
  using (exists (select 1 from public.stations s where s.id = station_id and s.host_id = auth.uid()))
  with check (exists (select 1 from public.stations s where s.id = station_id and s.host_id = auth.uid()));

-- הכתובת המדויקת: עד עכשיו רק לבעלים ולאדמין. עכשיו גם לנהג שאושר, כדי שיוכל לנווט (US-28).
create policy "Approved drivers read the exact location"
  on public.station_locations for select
  to authenticated
  using (public.is_approved_driver(station_id));

-- תמונות הטופס: באקט פרטי. <host_id>/<station_id>/<קובץ>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('station-form', 'station-form', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Hosts upload form photos to their folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'station-form'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_host)
  );

create policy "Owner and approved drivers see form photos"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'station-form'
    and (
      (storage.foldername(name))[1] = auth.uid()::text
      or public.is_admin()
      or exists (
        select 1 from public.charge_requests r
        where r.station_id::text = (storage.foldername(name))[2]
          and r.driver_id = auth.uid()
          and r.status in ('approved', 'confirmed', 'on_the_way', 'charging')
      )
    )
  );

create policy "Hosts delete their own form photos"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'station-form' and (storage.foldername(name))[1] = auth.uid()::text);

-- ---------- הגדרות התור של הספק ----------
-- כמה משקל לזמן ההגעה וכמה לזמן הטעינה המבוקש. תמיד יחד 100. ברירת מחדל 55/45 (US-110).
create table public.host_queue_settings (
  host_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  arrival_weight integer not null check (arrival_weight between 0 and 100),
  charge_weight integer not null check (charge_weight between 0 and 100),
  updated_at timestamptz not null default now(),
  check (arrival_weight + charge_weight = 100)
);

alter table public.host_queue_settings enable row level security;

revoke all on public.host_queue_settings from anon, authenticated;
grant select on public.host_queue_settings to authenticated;
grant insert (arrival_weight, charge_weight) on public.host_queue_settings to authenticated;
grant update (arrival_weight, charge_weight) on public.host_queue_settings to authenticated;

create policy "Hosts read their own settings"
  on public.host_queue_settings for select
  to authenticated
  using (host_id = auth.uid());

-- רק ספק מאומת מנהל תור.
create policy "Verified hosts save their settings"
  on public.host_queue_settings for insert
  to authenticated
  with check (host_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_host));

create policy "Verified hosts change their settings"
  on public.host_queue_settings for update
  to authenticated
  using (host_id = auth.uid())
  with check (host_id = auth.uid() and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_host));

-- ---------- מצב העמדה ----------
-- פתוחה: ידני, או לפי השעות של היום.
create function public.station_is_open(p_station uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select case s.manual_state
    when 'open' then true
    when 'closed' then false
    else exists (
      select 1 from public.station_hours h
      where h.station_id = s.id
        and h.weekday = extract(dow from now() at time zone 'Asia/Jerusalem')
        and (now() at time zone 'Asia/Jerusalem')::time between h.opens and h.closes
    )
  end
  from public.stations s
  where s.id = p_station;
$$;

-- תפוסה: מישהו בדרך אליה או מטעין בה.
create function public.station_is_busy(p_station uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.charge_requests r
    where r.station_id = p_station and r.status in ('on_the_way', 'charging')
  );
$$;

-- כל שאלות החובה נענו.
create function public.station_form_complete(p_station uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not exists (
    select 1 from public.host_form_questions q
    where q.active and q.required
      and not exists (select 1 from public.station_form_answers a where a.station_id = p_station and a.question_id = q.id)
  );
$$;

grant execute on function public.station_is_open(uuid) to authenticated;
grant execute on function public.station_is_busy(uuid) to authenticated;
grant execute on function public.station_form_complete(uuid) to authenticated;

-- חלון הגעה שעבר בלי שהנהג יצא לדרך: הבקשה פגה. נקרא בתחילת כל פעולה, במקום תזמון.
create function public.expire_stale_requests()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.charge_requests
  set status = 'expired', updated_at = now()
  where status in ('approved', 'confirmed') and window_end < now();
$$;

revoke execute on function public.expire_stale_requests() from public, anon, authenticated;

-- פתיחה או סגירה ידנית, או חזרה לשעות הקבועות. אי אפשר לסגור כשמישהו בדרך או מטעין.
create function public.set_station_manual_state(p_station uuid, p_state text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_state not in ('auto', 'open', 'closed') then
    raise exception 'מצב לא תקין';
  end if;
  if not exists (select 1 from public.stations where id = p_station and host_id = auth.uid()) then
    raise exception 'רק הבעלים משנים את מצב העמדה';
  end if;
  if p_state <> 'open' and public.station_is_busy(p_station) then
    raise exception 'אי אפשר לסגור את העמדה: נהג בדרך אליה או מטעין בה';
  end if;
  update public.stations set manual_state = p_state where id = p_station;
end;
$$;

revoke execute on function public.set_station_manual_state(uuid, text) from public, anon;
grant execute on function public.set_station_manual_state(uuid, text) to authenticated;

-- ---------- העמדות הפרטיות על המפה ----------
-- עמדות פעילות של מארחים ברדיוס, עם מיקום מקורב בלבד. mine: עמדה שלי (לא מבקשים בה).
create function public.nearby_private_stations(p_lat double precision, p_lng double precision, radius_km double precision)
returns table (
  id uuid,
  name text,
  area text,
  connector_type text,
  power_kw numeric,
  price_per_hour numeric,
  lat double precision,
  lng double precision,
  distance_km double precision,
  is_open boolean,
  is_busy boolean,
  accepts_requests boolean,
  mine boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  select * from (
    select s.id, s.name, s.area, s.connector_type, s.power_kw, s.price_per_hour, s.approx_lat, s.approx_lng,
      6371 * 2 * asin(sqrt(
        power(sin(radians(s.approx_lat - p_lat) / 2), 2) +
        cos(radians(p_lat)) * cos(radians(s.approx_lat)) * power(sin(radians(s.approx_lng - p_lng) / 2), 2)
      )) as distance_km,
      public.station_is_open(s.id),
      public.station_is_busy(s.id),
      public.station_form_complete(s.id),
      s.host_id = auth.uid()
    from public.stations s
    where s.status = 'active' and s.approx_lat is not null
  ) t
  where t.distance_km <= radius_km
  order by t.distance_km;
$$;

revoke execute on function public.nearby_private_stations(double precision, double precision, double precision) from public, anon;
grant execute on function public.nearby_private_stations(double precision, double precision, double precision) to authenticated;

-- ---------- העמדות שלי (לבעלים) ----------
create function public.my_stations()
returns table (
  id uuid,
  name text,
  area text,
  status text,
  manual_state text,
  address text,
  lat double precision,
  lng double precision,
  is_open boolean,
  is_busy boolean,
  form_complete boolean,
  waiting integer
)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id, s.name, s.area, s.status, s.manual_state, l.address, l.lat, l.lng,
    public.station_is_open(s.id),
    public.station_is_busy(s.id),
    public.station_form_complete(s.id),
    (select count(*)::integer from public.charge_requests r where r.station_id = s.id and r.status = 'waiting')
  from public.stations s
  left join public.station_locations l on l.station_id = s.id
  where s.host_id = auth.uid()
  order by s.created_at desc;
$$;

revoke execute on function public.my_stations() from public, anon;
grant execute on function public.my_stations() to authenticated;

-- ---------- התור ----------
-- ציון: נמוך = קודם. כל מדד מנורמל לפי הגבוה בתור (0 עד 1), ומוכפל במשקל שהבעלים קבע.
create function public.queue_weights(p_host uuid)
returns table (arrival_weight integer, charge_weight integer)
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(q.arrival_weight, 55), coalesce(q.charge_weight, 45)
  from (select 1) one
  left join public.host_queue_settings q on q.host_id = p_host;
$$;

revoke execute on function public.queue_weights(uuid) from public, anon, authenticated;

-- הבקשות הפעילות של עמדה, עם ציון ומקום בתור. רק לבעלים ולאדמין.
-- שם הנהג: שם פרטי בלבד. מיקום הנהג לא נחשף, רק זמן ההגעה והמרחק בכביש.
create function public.station_queue(p_station uuid)
returns table (
  id uuid,
  driver_name text,
  minutes_requested integer,
  eta_minutes integer,
  distance_km numeric,
  status text,
  window_start timestamptz,
  window_end timestamptz,
  trip_eta_minutes integer,
  trip_started_at timestamptz,
  created_at timestamptz,
  score numeric,
  queue_position integer
)
language plpgsql
security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_host uuid;
begin
  select host_id into v_host from public.stations where id = p_station;
  if v_host is distinct from auth.uid() and not public.is_admin() then
    raise exception 'רק הבעלים רואים את התור';
  end if;
  perform public.expire_stale_requests();
  return query
  with w as (select * from public.queue_weights(v_host)),
  waiting as (
    select r.*,
      max(r.eta_minutes) over () as max_eta,
      max(r.minutes_requested) over () as max_minutes
    from public.charge_requests r
    where r.station_id = p_station and r.status = 'waiting'
  ),
  scored as (
    select x.id,
      round((
        w.arrival_weight * coalesce(x.eta_minutes::numeric / nullif(x.max_eta, 0), 0)
        + w.charge_weight * coalesce(x.minutes_requested::numeric / nullif(x.max_minutes, 0), 0)
      ), 1) as score
    from waiting x, w
  )
  select r.id, split_part(p.full_name, ' ', 1), r.minutes_requested, r.eta_minutes, r.distance_km, r.status,
    r.window_start, r.window_end, r.trip_eta_minutes, r.trip_started_at, r.created_at,
    sc.score,
    case when sc.id is null then null
      else (rank() over (partition by (sc.id is null) order by sc.score, r.created_at))::integer end
  from public.charge_requests r
  join public.profiles p on p.id = r.driver_id
  left join scored sc on sc.id = r.id
  where r.station_id = p_station and r.status in ('waiting', 'approved', 'confirmed', 'on_the_way', 'charging')
  order by (r.status = 'waiting'), sc.score nulls first, r.created_at;
end;
$$;

revoke execute on function public.station_queue(uuid) from public, anon;
grant execute on function public.station_queue(uuid) to authenticated;

-- המקום שלי בתור (US-104), לפי אותו ציון.
create function public.my_queue_position(p_request uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.charge_requests;
  v_pos integer;
begin
  select * into r from public.charge_requests where id = p_request and driver_id = auth.uid();
  if r.id is null or r.status <> 'waiting' then
    return null;
  end if;
  with w as (select * from public.queue_weights((select host_id from public.stations where id = r.station_id))),
  waiting as (
    select x.id, x.created_at, x.eta_minutes, x.minutes_requested,
      max(x.eta_minutes) over () as max_eta,
      max(x.minutes_requested) over () as max_minutes
    from public.charge_requests x
    where x.station_id = r.station_id and x.status = 'waiting'
  ),
  ranked as (
    select x.id, rank() over (order by
      w.arrival_weight * coalesce(x.eta_minutes::numeric / nullif(x.max_eta, 0), 0)
      + w.charge_weight * coalesce(x.minutes_requested::numeric / nullif(x.max_minutes, 0), 0),
      x.created_at) as pos
    from waiting x, w
  )
  select pos into v_pos from ranked where id = p_request;
  return v_pos;
end;
$$;

revoke execute on function public.my_queue_position(uuid) from public, anon;
grant execute on function public.my_queue_position(uuid) to authenticated;

-- ---------- מעברי סטטוס ----------

-- הנהג מבקש לטעון (US-103, US-108, US-109). רק לעמדה פתוחה, פנויה, עם טופס מלא, ולא לעמדה של עצמו.
create function public.request_charge(p_station uuid, p_minutes integer, p_eta integer, p_distance numeric)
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
  if public.station_is_busy(p_station) then
    raise exception 'העמדה תפוסה עכשיו';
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

-- נעילה של בקשה והבדיקה שהקורא הוא הבעלים או הנהג שלה.
create function public.lock_request(p_id uuid, p_as text)
returns public.charge_requests
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.charge_requests;
begin
  perform public.expire_stale_requests();
  select * into r from public.charge_requests where id = p_id for update;
  if r.id is null then
    raise exception 'הבקשה לא נמצאה';
  end if;
  if p_as = 'host' and not exists (select 1 from public.stations s where s.id = r.station_id and s.host_id = auth.uid()) then
    raise exception 'רק הבעלים של העמדה';
  end if;
  if p_as = 'driver' and r.driver_id <> auth.uid() then
    raise exception 'רק הנהג שביקש';
  end if;
  if p_as = 'either' and r.driver_id <> auth.uid()
     and not exists (select 1 from public.stations s where s.id = r.station_id and s.host_id = auth.uid()) then
    raise exception 'אין הרשאה';
  end if;
  return r;
end;
$$;

revoke execute on function public.lock_request(uuid, text) from public, anon, authenticated;

-- הבעלים מאשר עם חלון הגעה (למשל היום 13:45-13:50).
create function public.approve_request(p_id uuid, p_window_start timestamptz, p_window_end timestamptz)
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

create function public.reject_request(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.charge_requests := public.lock_request(p_id, 'host');
begin
  if r.status not in ('waiting', 'approved') then
    raise exception 'אי אפשר לדחות בשלב הזה';
  end if;
  update public.charge_requests set status = 'rejected', updated_at = now() where id = p_id;
end;
$$;

-- הנהג אישר את הטופס ואת חלון ההגעה.
create function public.confirm_request(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.charge_requests := public.lock_request(p_id, 'driver');
begin
  if r.status <> 'approved' then
    raise exception 'הבקשה לא מחכה לאישור שלך';
  end if;
  update public.charge_requests set status = 'confirmed', updated_at = now() where id = p_id;
end;
$$;

-- "יוצאים עכשיו": הבעלים מקבל עדכון עם זמן ההגעה.
create function public.start_trip(p_id uuid, p_eta integer)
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
    raise exception 'העמדה תפוסה עכשיו';
  end if;
  update public.charge_requests
  set status = 'on_the_way', trip_eta_minutes = greatest(0, least(p_eta, 600)), trip_started_at = now(), updated_at = now()
  where id = p_id;
end;
$$;

-- הבעלים: הנהג הגיע ומטעין.
create function public.mark_charging(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.charge_requests := public.lock_request(p_id, 'host');
begin
  if r.status <> 'on_the_way' then
    raise exception 'הנהג עוד לא בדרך';
  end if;
  update public.charge_requests set status = 'charging', updated_at = now() where id = p_id;
end;
$$;

-- סיום הטעינה: הבעלים או הנהג. העמדה חוזרת להיות פנויה.
create function public.finish_charging(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.charge_requests := public.lock_request(p_id, 'either');
begin
  if r.status <> 'charging' then
    raise exception 'אין טעינה פעילה';
  end if;
  update public.charge_requests set status = 'done', updated_at = now() where id = p_id;
end;
$$;

-- הנהג מבטל (US-106).
create function public.cancel_request(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  r public.charge_requests := public.lock_request(p_id, 'driver');
begin
  if r.status not in ('waiting', 'approved', 'confirmed', 'on_the_way') then
    raise exception 'אי אפשר לבטל בשלב הזה';
  end if;
  update public.charge_requests set status = 'cancelled', updated_at = now() where id = p_id;
end;
$$;

revoke execute on function public.request_charge(uuid, integer, integer, numeric) from public, anon;
revoke execute on function public.approve_request(uuid, timestamptz, timestamptz) from public, anon;
revoke execute on function public.reject_request(uuid) from public, anon;
revoke execute on function public.confirm_request(uuid) from public, anon;
revoke execute on function public.start_trip(uuid, integer) from public, anon;
revoke execute on function public.mark_charging(uuid) from public, anon;
revoke execute on function public.finish_charging(uuid) from public, anon;
revoke execute on function public.cancel_request(uuid) from public, anon;
grant execute on function public.request_charge(uuid, integer, integer, numeric) to authenticated;
grant execute on function public.approve_request(uuid, timestamptz, timestamptz) to authenticated;
grant execute on function public.reject_request(uuid) to authenticated;
grant execute on function public.confirm_request(uuid) to authenticated;
grant execute on function public.start_trip(uuid, integer) to authenticated;
grant execute on function public.mark_charging(uuid) to authenticated;
grant execute on function public.finish_charging(uuid) to authenticated;
grant execute on function public.cancel_request(uuid) to authenticated;

-- ---------- עדכונים לשני הצדדים ----------
create function public.notify_charge_request()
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
      insert into public.notifications (user_id, type, important, title, body, link)
      values (new.driver_id, 'charge_request_expired', true, 'חלון ההגעה עבר', v_station || '. אפשר לבקש שוב.', v_driver_link);
    else
      null;
  end case;
  return new;
end;
$$;

revoke execute on function public.notify_charge_request() from public, anon, authenticated;

create trigger notify_charge_request
  after insert or update of status on public.charge_requests
  for each row execute function public.notify_charge_request();
