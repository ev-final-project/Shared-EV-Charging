-- שלב 2: עמדות של מארחים (US-44 עד US-48, US-50 עד US-53, US-56, US-57).
-- הכתובת המדויקת בטבלה נפרדת: נהגים רואים רק אזור ונקודה מעוגלת (US-28).

-- ---------- עמדות ----------
create table public.stations (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 2 and 80),
  description text check (char_length(description) <= 1000),
  area text not null check (char_length(trim(area)) between 2 and 80),  -- עיר או שכונה, גלוי לכולם
  connector_type text not null check (connector_type in ('type2', 'type1', 'ccs2', 'chademo', 'socket')),
  power_kw numeric(5, 1) not null check (power_kw > 0 and power_kw <= 400),
  price_per_hour numeric(6, 2) not null check (price_per_hour >= 0 and price_per_hour <= 1000),
  status text not null default 'draft' check (status in ('draft', 'active', 'inactive', 'suspended')),
  approx_lat double precision,
  approx_lng double precision,
  created_at timestamptz not null default now(),
  -- אי אפשר לפרסם עמדה בלי מיקום
  constraint active_station_has_location check (status <> 'active' or (approx_lat is not null and approx_lng is not null))
);

create index stations_host_id_idx on public.stations (host_id);

alter table public.stations enable row level security;

-- עמדה חדשה היא תמיד טיוטה. הנקודה המעוגלת נקבעת רק בטריגר למטה.
revoke all on public.stations from anon, authenticated;
grant select on public.stations to authenticated;
grant insert (name, description, area, connector_type, power_kw, price_per_hour) on public.stations to authenticated;
grant update (name, description, area, connector_type, power_kw, price_per_hour, status) on public.stations to authenticated;

create policy "Active stations are visible, hosts see their own, admins see all"
  on public.stations for select
  to authenticated
  using (status = 'active' or host_id = auth.uid() or public.is_admin());

create policy "Approved hosts add stations"
  on public.stations for insert
  to authenticated
  with check (
    host_id = auth.uid()
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_host)
  );

-- suspended שמור לאדמין: מארח לא משחרר עמדה מושעית ולא משעה בעצמו.
create policy "Hosts update their own stations"
  on public.stations for update
  to authenticated
  using (host_id = auth.uid() and status <> 'suspended')
  with check (host_id = auth.uid() and status <> 'suspended');

-- ---------- מיקום מדויק (פרטי) ----------
create table public.station_locations (
  station_id uuid primary key references public.stations (id) on delete cascade,
  address text not null check (char_length(trim(address)) between 2 and 200),
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180)
);

alter table public.station_locations enable row level security;

revoke all on public.station_locations from anon, authenticated;
grant select, insert on public.station_locations to authenticated;
grant update (address, lat, lng) on public.station_locations to authenticated;

create policy "Host and admins read the exact location"
  on public.station_locations for select
  to authenticated
  using (
    public.is_admin()
    or exists (select 1 from public.stations s where s.id = station_id and s.host_id = auth.uid())
  );

create policy "Hosts add the location of their own station"
  on public.station_locations for insert
  to authenticated
  with check (exists (select 1 from public.stations s where s.id = station_id and s.host_id = auth.uid()));

create policy "Hosts update the location of their own station"
  on public.station_locations for update
  to authenticated
  using (exists (select 1 from public.stations s where s.id = station_id and s.host_id = auth.uid()))
  with check (exists (select 1 from public.stations s where s.id = station_id and s.host_id = auth.uid()));

-- עיגול ל-2 ספרות (רשת של בערך קילומטר). קבוע ולא אקראי, כדי שאי אפשר יהיה לחשב ממוצע ולגלות את הבית.
create function public.set_station_approx_location()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.stations
  set approx_lat = round(new.lat::numeric, 2), approx_lng = round(new.lng::numeric, 2)
  where id = new.station_id;
  return new;
end;
$$;

revoke execute on function public.set_station_approx_location() from public, anon, authenticated;

create trigger station_location_changed
  after insert or update on public.station_locations
  for each row execute function public.set_station_approx_location();

-- ---------- תמונות ----------
create table public.station_photos (
  id uuid primary key default gen_random_uuid(),
  station_id uuid not null references public.stations (id) on delete cascade,
  path text not null unique,  -- <host_id>/<station_id>/<קובץ>
  created_at timestamptz not null default now()
);

create index station_photos_station_id_idx on public.station_photos (station_id);

alter table public.station_photos enable row level security;

revoke all on public.station_photos from anon, authenticated;
grant select, delete on public.station_photos to authenticated;
grant insert (station_id, path) on public.station_photos to authenticated;

-- מי שרואה את העמדה רואה את התמונות שלה (ההרשאות של stations חלות גם כאן).
create policy "Photos are visible with their station"
  on public.station_photos for select
  to authenticated
  using (exists (select 1 from public.stations s where s.id = station_id));

create policy "Hosts add photos to their own stations"
  on public.station_photos for insert
  to authenticated
  with check (
    path like auth.uid()::text || '/' || station_id::text || '/%'
    and exists (select 1 from public.stations s where s.id = station_id and s.host_id = auth.uid())
  );

create policy "Hosts delete photos of their own stations"
  on public.station_photos for delete
  to authenticated
  using (exists (select 1 from public.stations s where s.id = station_id and s.host_id = auth.uid()));

-- באקט ציבורי: אלה תמונות פרסום של העמדה, לא מסמכים.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('station-photos', 'station-photos', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy "Approved hosts upload station photos to their folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'station-photos'
    and (storage.foldername(name))[1] = auth.uid()::text
    and exists (select 1 from public.profiles p where p.id = auth.uid() and p.is_host)
  );

-- select נדרש כדי ש-remove של Supabase יעבוד.
create policy "Hosts see their own station photo files"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'station-photos' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "Hosts delete their own station photo files"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'station-photos' and (storage.foldername(name))[1] = auth.uid()::text);
