-- כתובת בית לכל משתמש, אישור תנאי שימוש, עדכון על עמדה ביתית חדשה ליד הבית, ומחיקת עמדה בידי הבעלים.
-- הכתובת נבחרת מההצעות של Google (כמו כתובת עמדה), וכך המערכת יודעת איפה המשתמש גר בלי שירותי מיקום.

-- ---------- כתובת בית ----------
-- פרטית: רק המשתמש עצמו רואה אותה. כתיבה רק דרך set_my_home.
create table public.user_homes (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  address text not null check (char_length(trim(address)) between 2 and 200),
  place_id text not null check (char_length(place_id) between 1 and 300),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  updated_at timestamptz not null default now()
);

alter table public.user_homes enable row level security;

revoke all on public.user_homes from anon, authenticated;
grant select on public.user_homes to authenticated;

create policy "Users read their own home"
  on public.user_homes for select
  to authenticated
  using (user_id = auth.uid());

create function public.set_my_home(p_address text, p_place_id text, p_lat double precision, p_lng double precision)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  insert into public.user_homes (user_id, address, place_id, lat, lng, updated_at)
  values (auth.uid(), trim(p_address), p_place_id, p_lat, p_lng, now())
  on conflict (user_id) do update
    set address = excluded.address, place_id = excluded.place_id, lat = excluded.lat, lng = excluded.lng, updated_at = now();
end;
$$;

revoke execute on function public.set_my_home(text, text, double precision, double precision) from public, anon;
grant execute on function public.set_my_home(text, text, double precision, double precision) to authenticated;

-- ---------- תנאי שימוש ועדכון על עמדות חדשות ----------
alter table public.profiles
  add column terms_accepted_at timestamptz,
  add column notify_new_nearby boolean not null default true;

grant update (notify_new_nearby) on public.profiles to authenticated;

create function public.accept_terms()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.profiles set terms_accepted_at = now() where id = auth.uid() and terms_accepted_at is null;
$$;

revoke execute on function public.accept_terms() from public, anon;
grant execute on function public.accept_terms() to authenticated;

-- ---------- הרשמה: כתובת ותנאים מגיעים עם פרטי ההרשמה ----------
-- כתובת חסרה או לא תקינה לא מכשילה את ההרשמה: מסך ההשלמה באפליקציה יבקש אותה.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
begin
  insert into public.profiles (id, full_name, terms_accepted_at)
  values (
    new.id,
    coalesce(nullif(trim(m->>'full_name'), ''), 'unknown'),
    case when m->>'terms_accepted' = 'true' then now() end
  );

  begin
    if nullif(trim(m->>'home_address'), '') is not null and nullif(m->>'home_place_id', '') is not null then
      insert into public.user_homes (user_id, address, place_id, lat, lng)
      values (new.id, trim(m->>'home_address'), m->>'home_place_id', (m->>'home_lat')::double precision, (m->>'home_lng')::double precision);
    end if;
  exception when others then
    null;
  end;
  return new;
end;
$$;

-- ---------- עמדה ביתית חדשה -> כל מי שגר עד 5 ק"מ ממנה ----------
-- פעם אחת לכל עמדה (גם אם תוסתר ותפורסם שוב), לא לבעלים, ולא למי שכיבה את העדכון.
create table public.station_new_alerts (
  station_id uuid primary key references public.stations (id) on delete cascade,
  sent_at timestamptz not null default now()
);

alter table public.station_new_alerts enable row level security;
revoke all on public.station_new_alerts from anon, authenticated;

create function public.alert_new_station_near_homes(p_station uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.stations;
begin
  select * into s from public.stations where id = p_station;
  if s.id is null or s.status <> 'active' or s.approx_lat is null then
    return;
  end if;
  insert into public.station_new_alerts (station_id) values (p_station) on conflict do nothing;
  if not found then
    return; -- כבר נשלח
  end if;

  insert into public.notifications (user_id, type, important, title, body, link)
  select h.user_id, 'new_nearby_station', false, 'עמדה ביתית חדשה ליד הבית',
    s.name || ', ' || s.area || '. עוד אפשרות לטעון קרוב אליך.', '/'
  from public.user_homes h
  join public.profiles p on p.id = h.user_id
  where p.notify_new_nearby
    and h.user_id <> s.host_id
    and 6371 * 2 * asin(sqrt(
      power(sin(radians(s.approx_lat - h.lat) / 2), 2) +
      cos(radians(h.lat)) * cos(radians(s.approx_lat)) * power(sin(radians(s.approx_lng - h.lng) / 2), 2)
    )) <= 5;
end;
$$;

revoke execute on function public.alert_new_station_near_homes(uuid) from public, anon, authenticated;

create function public.on_station_published()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'active' and old.status is distinct from 'active' then
    perform public.alert_new_station_near_homes(new.id);
  end if;
  return new;
end;
$$;

revoke execute on function public.on_station_published() from public, anon, authenticated;

create trigger station_published
  after update of status on public.stations
  for each row execute function public.on_station_published();

-- ---------- מחיקת עמדה בידי הבעלים ----------
-- מחיקה מלאה: ה-cascade מוחק מיקום, תמונות, שעות, טופס, בקשות, צ'אטים והיסטוריה.
-- המשתמשים אישרו בתנאי השימוש שהסרת עמדה מוחקת גם את הצ'אט. הקבצים באחסון נמחקים באפליקציה.
-- לא מוחקים כשנהג בדרך או מטעין. נהגים שממתינים או שאושרו מקבלים עדכון.
create function public.delete_station(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  s public.stations;
begin
  select * into s from public.stations where id = p_id for update;
  if s.id is null or s.host_id is distinct from auth.uid() then
    raise exception 'not your station' using errcode = '42501';
  end if;
  if exists (select 1 from public.charge_requests r where r.station_id = p_id and r.status in ('on_the_way', 'charging')) then
    raise exception 'station busy' using errcode = 'P0001';
  end if;

  insert into public.notifications (user_id, type, important, title, body, link)
  select distinct r.driver_id, 'station_deleted', true, 'העמדה הוסרה',
    s.name || ' הוסרה מהאפליקציה על ידי הבעלים, והבקשה שלך בוטלה.', '/'
  from public.charge_requests r
  where r.station_id = p_id and r.status in ('waiting', 'approved', 'confirmed');

  delete from public.stations where id = p_id;
end;
$$;

revoke execute on function public.delete_station(uuid) from public, anon;
grant execute on function public.delete_station(uuid) to authenticated;
