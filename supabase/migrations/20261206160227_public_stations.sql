-- Public EV charging stations from the Ministry of Transport open data (data.gov.il, agg_charge_stations).
-- Loaded by scripts/import-gov-stations.py; only Beer Sheva is imported for now.
create table public.public_stations (
  id integer primary key,            -- OBJECTID in the government dataset
  operator text not null,
  name text not null,
  address text,
  total_points integer not null default 0,
  fast_points integer not null default 0,
  slow_points integer not null default 0,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  city text not null,
  imported_at timestamptz not null default now()
);

alter table public.public_stations enable row level security;

create policy "Anyone can read public stations"
  on public.public_stations for select
  to anon, authenticated
  using (true);

-- Stations within radius_km of a point, nearest first (haversine, km).
create function public.nearby_public_stations(p_lat double precision, p_lng double precision, radius_km double precision)
returns table (
  id integer,
  operator text,
  name text,
  address text,
  total_points integer,
  fast_points integer,
  slow_points integer,
  lat double precision,
  lng double precision,
  distance_km double precision
)
language sql
stable
set search_path = ''
as $$
  select * from (
    select s.id, s.operator, s.name, s.address, s.total_points, s.fast_points, s.slow_points, s.lat, s.lng,
      6371 * 2 * asin(sqrt(
        power(sin(radians(s.lat - p_lat) / 2), 2) +
        cos(radians(p_lat)) * cos(radians(s.lat)) * power(sin(radians(s.lng - p_lng) / 2), 2)
      )) as distance_km
    from public.public_stations s
  ) t
  where t.distance_km <= radius_km
  order by t.distance_km;
$$;

grant execute on function public.nearby_public_stations(double precision, double precision, double precision) to anon, authenticated;
