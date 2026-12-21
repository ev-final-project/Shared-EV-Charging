-- Removes the automatic-bookings system (20261221100000_bookings.sql).
-- Decided 2026-12-21 with Shahar: the queue is charge_requests (owner approves with an arrival window),
-- see 20261221120000_private_charging.sql. Safe whether or not the bookings migration was ever run.

do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.unschedule(jobid) from cron.job where jobname = 'release-no-shows';
  end if;
end $$;

drop table if exists public.bookings cascade;

drop function if exists public.km_between(double precision, double precision, double precision, double precision);
drop function if exists public.station_state(uuid, timestamptz, timestamptz);
drop function if exists public.booking_score cascade;
drop function if exists public.notify_user(uuid, text, text, text, text);
drop function if exists public.booking_label cascade;
drop function if exists public.confirm_booking(uuid, boolean);
drop function if exists public.promote_queue(uuid);
drop function if exists public.on_booking_released() cascade;
drop function if exists public.release_no_shows();
drop function if exists public.nearby_host_stations(double precision, double precision, double precision);
drop function if exists public.station_slots(uuid, date);
drop function if exists public.create_booking(uuid, timestamptz, integer, double precision, double precision, text);
drop function if exists public.reject_booking(uuid);
drop function if exists public.cancel_booking(uuid);
drop function if exists public.arrive_booking(uuid);
drop function if exists public.ask_extension(uuid);
drop function if exists public.grant_extension(uuid);
drop function if exists public.finish_booking(uuid);
drop function if exists public.list_bookings(boolean);

alter table public.stations
  drop constraint if exists open_hours_in_order,
  drop column if exists open_days,
  drop column if exists open_from,
  drop column if exists open_to,
  drop column if exists max_minutes,
  drop column if exists distance_weight;
