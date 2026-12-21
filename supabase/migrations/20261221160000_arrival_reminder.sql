-- A driver on the way gets one reminder, when the trip's arrival time has passed, to press "הגעתי"
-- in the app, so the owner knows they arrived (the driver is in Waze / Google Maps, not in the app).
-- Runs every minute with pg_cron (Supabase Cron). Without pg_cron (local test DB) it is called directly.

alter table public.charge_requests add column arrival_reminded_at timestamptz;

create function public.send_arrival_reminders()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  n integer;
begin
  with due as (
    update public.charge_requests r
    set arrival_reminded_at = now()
    where r.status = 'on_the_way'
      and r.arrival_reminded_at is null
      and r.trip_started_at + make_interval(mins => coalesce(r.trip_eta_minutes, r.eta_minutes)) <= now()
    returning r.id, r.driver_id, r.station_id
  )
  insert into public.notifications (user_id, type, important, title, body, link)
  select d.driver_id, 'arrival_reminder', true,
    'הגעתם לעמדה?',
    s.name || ': לחצו "הגעתי" באפליקציה כדי לעדכן את הבעלים שאתם כאן.',
    '/profile/request?id=' || d.id
  from due d join public.stations s on s.id = d.station_id;
  get diagnostics n = row_count;
  return n;
end;
$$;

revoke execute on function public.send_arrival_reminders() from public, anon, authenticated;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.unschedule(jobid) from cron.job where jobname = 'arrival-reminders';
    perform cron.schedule('arrival-reminders', '* * * * *', 'select public.send_arrival_reminders()');
  end if;
end $$;
