-- עדכון "עמדה ביתית חדשה ליד הבית" רק כשהעמדה באמת מוכנה לקבל בקשות:
-- פורסמה (active) וגם כל שאלות החובה בטופס הבעלים נענו. עד עכשיו נשלח כבר בפרסום, גם כשהטופס חסר.
-- נשלח כשהתנאי האחרון מתקיים: בפרסום (אם הטופס כבר מלא), או בשמירת התשובה האחרונה לטופס (אם כבר פורסמה).
-- עדיין פעם אחת לכל עמדה (station_new_alerts).

create or replace function public.alert_new_station_near_homes(p_station uuid)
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
  if not public.station_form_complete(p_station) then
    return; -- עוד לא מקבלת בקשות: נשלח כשהטופס יושלם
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

-- הטופס הושלם אחרי הפרסום.
create function public.on_station_form_answered()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.alert_new_station_near_homes(new.station_id);
  return new;
end;
$$;

revoke execute on function public.on_station_form_answered() from public, anon, authenticated;

create trigger station_form_answered
  after insert or update on public.station_form_answers
  for each row execute function public.on_station_form_answered();

-- עמדות שכבר פעילות ומוכנות אינן "חדשות": מסמנים אותן כאילו נשלח, כדי ששמירה חוזרת של הטופס לא תשלח עדכון.
-- עמדה פעילה שהטופס שלה עוד חסר (כמו עמדת בדיקה) תשלח עדכון כשהטופס יושלם.
insert into public.station_new_alerts (station_id)
select s.id from public.stations s
where s.status = 'active' and public.station_form_complete(s.id)
on conflict do nothing;
