-- הודעות push (קופצות בטלפון גם כשהאפליקציה סגורה), ועדכון על עמדות פרטיות שהתפנו לידי.
-- כל שורה חדשה ב-notifications נשלחת כ-push על ידי ה-Edge Function בשם send-push
-- (Database Webhook על INSERT ב-notifications, מוגדר ב-Supabase Dashboard; ראו docs/ARCHITECTURE.md).

-- ---------- מנויי push ----------
-- מנוי אחד לכל דפדפן או טלפון. המפתחות מגיעים מהדפדפן (Web Push), ונשמרים רק לשליחה.
create table public.push_subscriptions (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now()
);

create index push_subscriptions_user_idx on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

revoke all on public.push_subscriptions from anon, authenticated;
grant select, delete on public.push_subscriptions to authenticated;
grant insert (endpoint, p256dh, auth) on public.push_subscriptions to authenticated;

create policy "Users see their own subscriptions"
  on public.push_subscriptions for select
  to authenticated
  using (user_id = auth.uid());

create policy "Users add their own subscriptions"
  on public.push_subscriptions for insert
  to authenticated
  with check (user_id = auth.uid());

create policy "Users remove their own subscriptions"
  on public.push_subscriptions for delete
  to authenticated
  using (user_id = auth.uid());

-- ---------- עמדות לידי ----------
-- רק מי שביקש. המיקום נשמר מעוגל (כמו approx_lat של עמדה, בערך קילומטר), ולא מוצג לאף אחד.
alter table public.profiles add column notify_nearby boolean not null default false;
grant update (notify_nearby) on public.profiles to authenticated;

create table public.user_areas (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  lat numeric(5, 2) not null check (lat between -90 and 90),
  lng numeric(5, 2) not null check (lng between -180 and 180),
  updated_at timestamptz not null default now()
);

alter table public.user_areas enable row level security;

revoke all on public.user_areas from anon, authenticated;

-- כתיבה רק דרך הפונקציה, שמעגלת בעצמה.
create function public.update_my_area(p_lat double precision, p_lng double precision)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.user_areas (user_id, lat, lng, updated_at)
  values (auth.uid(), round(p_lat::numeric, 2), round(p_lng::numeric, 2), now())
  on conflict (user_id) do update set lat = excluded.lat, lng = excluded.lng, updated_at = now();
$$;

revoke execute on function public.update_my_area(double precision, double precision) from public, anon;
grant execute on function public.update_my_area(double precision, double precision) to authenticated;

-- ---------- עמדה פרטית נפתחה או התפנתה -> מי שגר לידה ----------
-- רדיוס 5 ק"מ, לכל היותר עדכון אחד לעמדה בשעה, ולא לבעלים.
create table public.station_nearby_alerts (
  station_id uuid primary key references public.stations (id) on delete cascade,
  sent_at timestamptz not null
);

alter table public.station_nearby_alerts enable row level security;
revoke all on public.station_nearby_alerts from anon, authenticated;

create function public.alert_nearby(p_station uuid)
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
  if not public.station_is_open(p_station) or public.station_is_busy(p_station) or not public.station_form_complete(p_station) then
    return;
  end if;
  if exists (select 1 from public.station_nearby_alerts a where a.station_id = p_station and a.sent_at > now() - interval '1 hour') then
    return;
  end if;
  insert into public.station_nearby_alerts (station_id, sent_at) values (p_station, now())
  on conflict (station_id) do update set sent_at = now();

  insert into public.notifications (user_id, type, important, title, body, link)
  select u.user_id, 'nearby_station', false, 'עמדה פנויה לידך',
    s.name || ', ' || s.area || '. אפשר לבקש לטעון עכשיו.', '/'
  from public.user_areas u
  join public.profiles p on p.id = u.user_id
  where p.notify_nearby
    and u.user_id <> s.host_id
    and u.updated_at > now() - interval '7 days'
    and 6371 * 2 * asin(sqrt(
      power(sin(radians(s.approx_lat - u.lat::float8) / 2), 2) +
      cos(radians(u.lat::float8)) * cos(radians(s.approx_lat)) * power(sin(radians(s.approx_lng - u.lng::float8) / 2), 2)
    )) <= 5;
end;
$$;

revoke execute on function public.alert_nearby(uuid) from public, anon, authenticated;

-- נפתחה ידנית.
create function public.on_station_opened()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.manual_state = 'open' and old.manual_state is distinct from 'open' then
    perform public.alert_nearby(new.id);
  end if;
  return new;
end;
$$;

revoke execute on function public.on_station_opened() from public, anon, authenticated;

create trigger station_opened
  after update of manual_state on public.stations
  for each row execute function public.on_station_opened();

-- התפנתה: הטעינה הסתיימה, או שהנהג שהיה בדרך ביטל.
create function public.on_station_freed()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.status in ('on_the_way', 'charging') and new.status in ('done', 'cancelled') then
    perform public.alert_nearby(new.station_id);
  end if;
  return new;
end;
$$;

revoke execute on function public.on_station_freed() from public, anon, authenticated;

create trigger station_freed
  after update of status on public.charge_requests
  for each row execute function public.on_station_freed();
