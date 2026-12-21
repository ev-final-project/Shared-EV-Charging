// בדיקת ההזמנות והתור (US-29, US-60, US-102, US-103, US-118) על Postgres בזיכרון. לא נוגע במסד האמיתי.
// הרצה: npm run test:db. לא נבדק כאן: שני חיבורים במקביל (יש כאן חיבור אחד), ולכן האילוצים נבדקים ישירות.
import { PGlite } from '@electric-sql/pglite';
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist';
import fs from 'node:fs';

const DIR = new URL('../supabase/migrations/', import.meta.url);
const db = new PGlite({ extensions: { btree_gist } });

// מה ש-Supabase נותן מראש: תפקידים, auth ו-storage.
await db.exec(`
  create role anon; create role authenticated; create schema auth; create schema storage; create schema extensions;
  create table auth.users (id uuid primary key, raw_user_meta_data jsonb);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public bool, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
  create function storage.foldername(n text) returns text[] language sql as $$ select (string_to_array(n, '/'))[1:1] $$;
  create publication supabase_realtime;
  grant usage on schema public, auth, storage to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;`);
for (const f of fs.readdirSync(DIR).sort()) await db.exec(fs.readFileSync(new URL(f, DIR), 'utf8'));

const id = (n) => `${String(n).repeat(8)}-0000-4000-8000-000000000000`;
const [H1, H2, D1, D2, D3] = [1, 2, 3, 4, 5].map(id);
for (const [u, name] of [[H1, 'host1'], [H2, 'host2'], [D1, 'driver1'], [D2, 'driver2'], [D3, 'driver3']])
  await db.exec(`insert into auth.users values ('${u}', '{"full_name":"${name}"}')`);
await db.exec(`update profiles set identity_verified = true, phone = '050-0000000'; update profiles set is_host = true where id in ('${H1}', '${H2}')`);

let failed = 0;
async function as(uid, sql, role = 'authenticated') {
  await db.exec(`set app.uid = '${uid}'; set role ${role}`);
  try {
    return (await db.query(sql)).rows;
  } catch (e) {
    return `ERR ${e.message}`;
  } finally {
    await db.exec('reset role');
  }
}
function check(name, ok, got) {
  if (!ok) failed++;
  console.log(ok ? 'ok  ' : 'FAIL', name, ok ? '' : JSON.stringify(got));
}
const fails = async (name, uid, sql, text, role) => {
  const r = await as(uid, sql, role);
  check(name, typeof r === 'string' && r.includes(text), r);
};
const works = async (name, uid, sql) => {
  const r = await as(uid, sql);
  check(name, Array.isArray(r), r);
  return Array.isArray(r) ? r[0] && Object.values(r[0])[0] : null;
};

// 4 עמדות: S1 של host1, והשאר של host2. פתוחות כל יום 08:00 עד 20:00, עד שעתיים.
const S = [];
for (const h of [H1, H2, H2, H2]) {
  const [{ id: s }] = await as(h, `insert into stations (name, area, connector_type, power_kw, price_per_hour) values ('Home', 'Ramot', 'type2', 11, 15) returning id`);
  await as(h, `insert into station_locations values ('${s}', 'Rager 1', 31.25678, 34.79123)`);
  await as(h, `update stations set status = 'active' where id = '${s}'`);
  S.push(s);
}
const at = (time) => `(((now() at time zone 'Asia/Jerusalem')::date + 1) + time '${time}') at time zone 'Asia/Jerusalem'`;
const book = (s, time = '10:00', min = 60, lat = 31.25) => `select create_booking('${s}', ${at(time)}, ${min}, ${lat}, 34.79)`;
const status = async (b) => (await db.query(`select status from bookings where id = '${b}'`)).rows[0].status;

// ---- הנחיות הספק וחלון הזמן ----
await fails('no hours set = closed', D1, book(S[0]), 'סגורה');
const rules = `set open_days = '{0,1,2,3,4,5,6}', open_from = '08:00', open_to = '20:00', max_minutes = 120`;
await as(H1, `update stations ${rules} where host_id = '${H1}'`);
await as(H2, `update stations ${rules} where host_id = '${H2}'`);
await as(H2, `update stations set max_minutes = 30 where host_id = '${H1}'`);
check('foreign host cannot change rules', (await db.query(`select 1 from stations where max_minutes = 30`)).rows.length === 0);
await fails('bad day', H1, `update stations set open_days = '{9}'`, 'check');
await fails('before opening', D1, book(S[0], '07:30'), 'סגורה');
await fails('ends after closing', D1, book(S[0], '19:30'), 'סגורה');
await fails('longer than max', D1, book(S[0], '10:00', 150), '120');
await fails('not on half hour', D1, book(S[0], '10:10'), 'שעה תקינה');
await fails('in the past', D1, `select create_booking('${S[0]}', ${at('10:00')} - interval '2 days', 60, 31, 34)`, 'שעה תקינה');
await fails('own station', H1, book(S[0]), 'שלך');
await fails('no location', D1, book(S[0], '10:00', 60, 'null'), 'המיקום');
await fails('anon', '', book(S[0]), 'permission denied', 'anon');
await db.exec(`update profiles set identity_verified = false where id = '${D1}'`);
await fails('unverified driver', D1, book(S[0]), 'לאמת זהות');
await db.exec(`update profiles set identity_verified = true, phone = null where id = '${D1}'`);
await fails('no phone', D1, book(S[0]), 'טלפון');
await db.exec(`update profiles set phone = '0501234567' where id = '${D1}'`);
check('24 half-hour slots', (await as(D1, `select * from station_slots('${S[0]}', (${at('10:00')})::date)`)).length === 24);

// ---- ניסיון לתפוס כמה עמדות ----
// ארבעה נהגים תופסים את ארבע העמדות, ואז אפשר לבדוק את התור.
const B = [6, 7, 8, 9].map(id);
for (const u of B) await db.exec(`insert into auth.users values ('${u}', '{"full_name":"busy"}'); update profiles set identity_verified = true, phone = '0500000000' where id = '${u}'`);
await db.exec(`update profiles set phone = null where id = '${H1}'`);
await fails('host without phone', B[0], book(S[0]), 'המארח עוד לא');
await db.exec(`update profiles set phone = '052-1111111' where id = '${H1}'`);
const hold = [];
for (let i = 0; i < 4; i++) hold.push(await works(`free time ${i + 1} is booked`, B[i], book(S[i], '10:00', 120)));
check('free time is approved at once, without the host', (await status(hold[0])) === 'approved');
const b1 = await works('queue 1', D1, book(S[0]));
const b2 = await works('queue 2', D1, book(S[1], '10:30'));
const b3 = await works('queue 3', D1, book(S[2]));
check('taken time waits in the queue', (await status(b1)) === 'pending');
await fails('same station twice', D1, book(S[0], '10:30'), 'כבר בתור');
await fails('4th queue at the same time', D1, book(S[3]), 'עד 3');
const other = await works('another free time is fine', D1, book(S[3], '15:00'));
await fails('direct read', D1, 'select * from bookings', 'permission denied');
await fails('direct write', D1, `update bookings set status = 'approved'`, 'permission denied');
await fails('direct insert', D1, `insert into bookings (station_id, driver_id, period, minutes, total_price, distance_km) values ('${S[0]}', '${D1}', 'empty', 30, 0, 0)`, 'permission denied');

// ---- פרטיות לפני אישור ----
let mine = (await as(D1, 'select * from list_bookings(false)')).find((r) => r.id === b1);
check('hidden before approval', !mine.address && !mine.lat && !mine.person_phone && mine.distance_km === null && mine.score === null && mine.queue_place === 1, mine);
check('price from the server', Number(mine.total_price) === 15, mine);
let hostView = (await as(H1, 'select * from list_bookings(true)')).find((r) => r.id === b1);
check('host sees name and distance, no phone', hostView.person_name === 'driver1' && hostView.distance_km > 0 && !hostView.person_phone, hostView);
check('other host sees only own stations', (await as(H2, 'select * from list_bookings(true)')).every((r) => r.id !== b1));

// ---- תור וציון ----
const far = await works('far driver', D2, book(S[0], '10:00', 60, 31.45));
const long = await works('near, long charge', D3, book(S[0], '10:00', 120));
const order = async () => (await as(H1, 'select * from list_bookings(true)')).filter((r) => r.queue_place).sort((a, b) => a.queue_place - b.queue_place).map((r) => r.id);
check('55/45: near+short, near+long, far', JSON.stringify(await order()) === JSON.stringify([b1, long, far]), await order());
await as(H1, `update stations set distance_weight = 100`);
check('host prefers near: far is last', (await order())[2] === far, await order());
await as(H1, `update stations set distance_weight = 0`);
check('host prefers short: long is last', (await order())[2] === long, await order());

// ---- התור מתקדם לבד ----
await fails('stranger cannot cancel', D3, `select cancel_booking('${hold[0]}')`, 'לא נמצאה');
await works('the holder cancels', B[0], `select cancel_booking('${hold[0]}')`);
check('first by score gets the spot, no host action', (await status(b1)) === 'approved');
check('the others keep waiting', (await status(far)) === 'pending' && (await status(long)) === 'pending');
check('his other queues at that time are cancelled', (await status(b2)) === 'cancelled' && (await status(b3)) === 'cancelled');
check('his booking at another time stays', (await status(other)) === 'approved');
const told = (await db.query(`select user_id, type from notifications where type in ('booking_approved', 'booking_new')`)).rows;
check('driver and host are told', told.some((n) => n.user_id === D1 && n.type === 'booking_approved') && told.filter((n) => n.user_id === H1).length === 2, told);
await fails('approved driver asks elsewhere', D1, book(S[1]), 'כבר יש לכם');
await works('free another station', B[2], `select cancel_booking('${hold[2]}')`);
for (const [name, col, who, st] of [['one car per station', 'station', D2, S[0]], ['one station per driver', 'driver', D1, S[2]]]) {
  let err = '';
  await db.query(`insert into bookings (station_id, driver_id, period, minutes, total_price, distance_km, status)
    select '${st}', '${who}', period, 60, 0, 0, 'approved' from bookings where id = '${b1}'`).catch((e) => (err = e.message));
  check(`constraint: ${name}`, err.includes(`per_${col}`), err);
}
mine = (await as(D1, 'select * from list_bookings(false)')).find((r) => r.id === b1);
check('address and phone after approval', mine.address === 'Rager 1' && mine.person_phone === '052-1111111' && mine.lat === 31.25678, mine);
const waiting = (await as(D2, 'select * from list_bookings(false)'))[0];
check('waiting driver sees place, taken, no address', waiting.status === 'pending' && waiting.queue_place === 1 && !waiting.address, waiting);
check('slot shows busy', (await as(D2, `select * from station_slots('${S[0]}', (${at('10:00')})::date)`)).filter((r) => r.state === 'busy').length === 2);

// ---- הספק מוציא מהתור ----
await fails('other host cannot remove', H2, `select reject_booking('${long}')`, 'לא בתור');
await fails('driver cannot remove', D2, `select reject_booking('${long}')`, 'לא בתור');
await works('host removes a driver from the queue', H1, `select reject_booking('${long}')`);
await works('host cancels a booking', H1, `select cancel_booking('${b1}')`);
check('removed driver is skipped, next one gets in', (await status(long)) === 'rejected' && (await status(far)) === 'approved');

// ---- הגעה וסיום ----
await fails('too early to arrive', D2, `select arrive_booking('${far}')`, '15 דקות');
await db.exec(`update bookings set period = tstzrange(now() - interval '5 minutes', now() + interval '55 minutes') where id = '${far}'`);
await fails('another driver arrives', D1, `select arrive_booking('${far}')`, '15 דקות');
await works('arrive', D2, `select arrive_booking('${far}')`);
await fails('cannot cancel after arrival', H1, `select cancel_booking('${far}')`, 'אי אפשר לבטל');
await works('finish', D2, `select finish_booking('${far}')`);
const done = (await as(D2, 'select * from list_bookings(false)')).find((r) => r.id === far);
check('phone and address hidden again', done.status === 'completed' && !done.address && !done.person_phone, done);
await db.exec(`update bookings set status = 'pending', period = tstzrange(now() - interval '3 hours', now() - interval '1 hour') where id = '${long}'`);
check('request that never got a spot expires', (await as(D3, 'select * from list_bookings(false)'))[0].status === 'expired');
await fails('expired cannot be removed', H1, `select reject_booking('${long}')`, 'לא בתור');

// ---- סיום מוקדם באמצע הזמן שביקשו: הבא נכנס מחצי השעה הנוכחית ומשלם רק עליה ----
const slot = `date_bin('30 minutes', now(), '2000-01-01')`;
await as(H1, `update stations set open_from = '00:00', open_to = '24:00' where host_id = '${H1}'`);
const put = async (who, st, from, to) => (await db.query(`insert into bookings (station_id, driver_id, period, minutes, total_price, distance_km, status)
  values ('${S[0]}', '${who}', tstzrange(${slot} + interval '${from}', ${slot} + interval '${to}'), 60, 20, 1, '${st}') returning id`)).rows[0].id;
const charging = await put(B[1], 'arrived', '-60 minutes', '60 minutes');
const next = await put(B[2], 'pending', '-30 minutes', '30 minutes');
const sameDay = (await db.query(`select (${slot} + interval '30 minutes') at time zone 'Asia/Jerusalem' <= date_trunc('day', now() at time zone 'Asia/Jerusalem') + interval '1 day'
  and extract(epoch from ${slot} + interval '30 minutes' - now()) > 900 as ok`)).rows[0].ok;
await works('early finish', B[1], `select finish_booking('${charging}')`);
const got = (await db.query(`select status, minutes, total_price::float as price from bookings where id = '${next}'`)).rows[0];
check('next driver enters for the time that is left', sameDay ? got.status === 'approved' && got.minutes === 30 && got.price === 10 : got.status === 'pending', got);
const c2 = await put(B[3], 'pending', '30 minutes', '90 minutes');
await db.exec(`update bookings set status = 'approved' where id = '${c2}'`);
const behind = await put(D3, 'pending', '30 minutes', '90 minutes');
await db.exec(`delete from auth.users where id = '${B[3]}'; delete from profiles where id = '${B[3]}'`);
const open = (await db.query(`select station_state('${S[0]}', ${slot} + interval '30 minutes', ${slot} + interval '90 minutes') as s`)).rows[0].s;
check('deleting an account frees the spot too', (await status(behind)) === (open === 'closed' ? 'pending' : 'approved'), open);

// ---- נהג שלא הגיע, והארכה ----
const late = await works('booked', B[0], book(S[1], '16:00'));
const next2 = await works('someone waits', D2, book(S[1], '16:00'));
const lonely = await works('booked, nobody waits', B[0], book(S[1], '18:00'));
const tick = () => db.query('select release_no_shows()');
const deadline = (b, min) => db.exec(`update bookings set arrive_by = now() + interval '${min} minutes' where id = '${b}'`);
const left = async (b) => (await db.query(`select round(extract(epoch from arrive_by - now()) / 60)::int as m from bookings where id = '${b}'`)).rows[0].m;
check('deadline is 15 minutes after the start', (await db.query(`select arrive_by = lower(period) + interval '15 minutes' as ok from bookings where id = '${late}'`)).rows[0].ok);
await deadline(late, 2);
await fails('only the driver asks', D3, `select ask_extension('${late}')`, 'אי אפשר');
await works('driver asks for more time', B[0], `select ask_extension('${late}')`);
await fails('asks once', B[0], `select ask_extension('${late}')`, 'אי אפשר');
check('asking alone does not move the deadline', (await left(late)) === 2, await left(late));
await fails('driver cannot grant', B[0], `select grant_extension('${late}')`, 'אי אפשר');
await fails('other host cannot grant', H1, `select grant_extension('${late}')`, 'אי אפשר');
await works('host grants', H2, `select grant_extension('${late}')`);
check('deadline moved by 15 minutes', (await left(late)) === 17, await left(late));
await tick();
check('extended driver keeps the spot', (await status(late)) === 'approved');
await deadline(late, -1);
await deadline(lonely, -1);
await tick();
check('no-show gives the spot to the next driver', (await status(late)) === 'cancelled' && (await status(next2)) === 'approved');
check('nobody waiting: the booking stays', (await status(lonely)) === 'approved');
await fails('release is not exposed', D1, 'select release_no_shows()', 'permission denied');

// ---- עמדות קרובות ----
const near = await as(D1, 'select * from nearby_host_stations(31.25, 34.79, 30)');
check('driver sees 4 stations, rounded location', near.length === 4 && near.every((r) => r.lat === 31.26 && r.lng === 34.79), near);
check('host does not see own station', (await as(H1, 'select * from nearby_host_stations(31.25, 34.79, 30)')).length === 3);
await as(H1, `update stations set open_days = array[extract(dow from (now() at time zone 'Asia/Jerusalem')::date + 2)]::smallint[]`);
const locked = (await as(D1, 'select * from nearby_host_stations(31.25, 34.79, 30)')).find((r) => r.id === S[0]);
check('closed station says when it opens', locked.state === 'closed' && locked.next_free_at > new Date(), locked);
await fails('internal function is not exposed', D1, `select notify_user('${D2}', 'x', 'x', 'x', '/')`, 'permission denied');
await fails('internal state function is not exposed', D1, `select station_state('${S[0]}', now(), now())`, 'permission denied');

console.log(failed ? `${failed} FAILED` : 'ALL PASS');
process.exit(failed ? 1 : 0);
