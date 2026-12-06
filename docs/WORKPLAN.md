# Work plan

Staged plan for building EV Charging Sharing from the user stories (US-01 … US-95, see [USER_STORIES.md](USER_STORIES.md)).
Two people: **A = Shahar**, **B = partner**. One stage at a time; every stage ends with
something working on the live site (https://shared-ev-charging.vercel.app).

How we work (branches, PRs, migrations, adding stories): see [CONTRIBUTING.md](../CONTRIBUTING.md).
System design: see [ARCHITECTURE.md](ARCHITECTURE.md).

## Status

Update this table in the PR that finishes a stage.

| Stage | Name | Status |
|---|---|---|
| 0 | Team setup | ⏳ invite B, both sign up |
| 1 | Account and modes | ⏳ A: in PR `stage-1/a-account` |
| 2 | Host: stations | ⬜ |
| 3 | Host: availability | ⬜ |
| 4 | Driver: search and map | ⬜ |
| 5 | Station details | ⬜ |
| 6 | Booking requests and approval | ⬜ |
| 7 | Charging session | ⬜ |
| 8 | Reviews and reports | ⬜ |
| 9 | Notifications | ⬜ |
| 10 | Messaging | ⬜ |
| 11 | Admin | ⬜ |
| 12 | Polish, tests, submission | ⬜ |

Already done before this plan: US-01 sign up, US-02 log in, US-06 log out, `profiles` table, web deploy.

## Rules for every stage

1. **Split by folder, not by file.** A and B each own different folders in a stage, so their
   branches don't conflict. The split is listed per stage.
2. **One database owner per stage.** Only the person marked "DB" writes migrations in that stage.
   The other person codes against the agreed table shape written in the stage section.
3. **Agree on the shape first.** Day 1 of each stage: both read the stage section, the DB owner
   pushes the migration, then both build screens.
4. **Done means:** all stage stories work on the live site, `npm run typecheck` passes, and the
   status table above is updated.

## Stage 0: Team setup

Goal: both people can run, change and deploy the app.

| Who | Task |
|---|---|
| A | Merge `web/vercel` + `docs/*` into `main`; set Vercel production branch to `main` |
| A | Invite B to GitHub repo, Supabase org and Vercel project |
| A | In Supabase: turn off **Confirm email**; set Site URL to the Vercel URL |
| B | Clone, `npm install`, copy `.env.example` → `.env` with the cloud values, `npm run web` |
| Both | Each creates one test user on the live site; read this file and CONTRIBUTING.md |

## Stage 1: Account and modes

Stories: US-03, US-04, US-05, US-07, US-09, US-11, US-12, US-13, US-14

| | A (DB) | B |
|---|---|---|
| Owns | `app/(auth)/`, `app/profile/`, `supabase/` | `app/_layout.tsx`, `app/(driver)/`, `app/(host)/`, `lib/mode.ts` |
| Builds | Forgot password (US-03), edit profile (US-04), avatar upload to Storage bucket `avatars` (US-05) | Driver/Host mode switch: two tab groups, mode saved in storage and restored on open (US-07, 09, 11–14) |

DB: `profiles` gets `phone text`, `is_host boolean default false`. Storage bucket `avatars`
(public read, owner write).

## Stage 2: Host: stations

Stories: US-08, US-44, US-45, US-46, US-47, US-48, US-50, US-51, US-52, US-53, US-56, US-57

| | A (DB) | B |
|---|---|---|
| Owns | `supabase/`, `app/(host)/stations/new*`, `components/MapPicker*` | `app/(host)/stations/index*`, `app/(host)/stations/[id]*` |
| Builds | "Become a host" (US-08), add-station form with map picker and photos (US-44–48), publish (US-50) | My Stations list (US-51), management page (US-52), edit (US-53), deactivate/activate (US-56, 57) |

DB: `stations` (host_id, name, description, address, location geography, connector_type,
power_kw, price_per_hour, status `draft|active|inactive|suspended`), `station_photos`,
Storage bucket `station-photos`. RLS: everyone reads `active`, host manages own.

## Stage 3: Host: availability

Stories: US-49, US-54, US-55

| | A | B (DB) |
|---|---|---|
| Owns | `app/(host)/stations/[id]/availability*` | `supabase/`, `lib/availability.ts` |
| Builds | Weekly schedule editor (US-49, 54) and block-dates UI (US-55) | Tables + a `get_free_slots(station_id, date)` function used by stages 4–6 |

DB: `availability_rules` (station_id, weekday, start_time, end_time), `availability_blocks`
(station_id, period tstzrange).

## Stage 4: Driver: search and map

Stories: US-15 … US-25

| | A (DB) | B |
|---|---|---|
| Owns | `supabase/`, `app/(driver)/index*`, `components/SearchBar*`, `components/Filters*` | `app/(driver)/map*`, `components/StationCard*`, `components/StationMap*` |
| Builds | Search bar Where/When/time (US-15–18), `search_stations` RPC, list results + filters (US-19–21, 25) | Station cards (US-20), map view with OSM tiles, list/map toggle, search-as-you-move (US-22–24) |

DB: RPC `search_stations(lat, lng, radius_km, start, end, connector, min_power, max_price)`.

## Stage 5: Station details

Stories: US-26, US-27, US-28 (and the rating/host slots for US-69, US-70 as placeholders)

| | A | B |
|---|---|---|
| Owns | `app/station/[id]*` | `components/SlotPicker*`, `components/HostCard*` |
| Builds | Details page with photos, info, approximate map (US-26, 28) | Available slots for a chosen date using `get_free_slots` (US-27), host card placeholder |

DB: none (uses stage 2–3 tables).

## Stage 6: Booking requests and approval

Stories: US-29 … US-37, US-58 … US-63, US-65

| | A (DB) | B |
|---|---|---|
| Owns | `supabase/`, `app/station/[id]/book*`, `app/(driver)/bookings*` | `app/(host)/requests*`, `app/(host)/bookings*` |
| Builds | Pick slot + price preview (US-29, 30), `create_booking` RPC, confirmation (US-31, 32), My Bookings: status, upcoming, history, details, cancel (US-33–37) | Booking requests list + details, approve/reject (US-58–61), upcoming/previous station bookings (US-62, 63), host cancel (US-65) |

DB: `bookings` (station_id, driver_id, period tstzrange, total_price, status
`pending|approved|rejected|cancelled|active|completed`), GiST exclusion on approved/active
overlaps. RPCs `create_booking`, `respond_booking`, `cancel_booking`. Price computed on the server.

## Stage 7: Charging session

Stories: US-38 … US-43, US-64

| | A | B (DB) |
|---|---|---|
| Owns | `app/booking/[id]*` (driver side) | `supabase/`, `app/(host)/stations/[id]/sessions*` |
| Builds | Navigate link (US-38), I've arrived / Start / Finish buttons, active view, summary (US-39–43) | Status transitions RPC `update_session`, host view of active sessions (US-64) |

DB: `bookings` gets `arrived_at`, `started_at`, `finished_at`.

## Stage 8: Reviews and reports

Stories: US-66 … US-72

| | A (DB) | B |
|---|---|---|
| Owns | `supabase/`, `app/booking/[id]/review*` | `app/station/[id]/reviews*`, `app/host/[id]*`, `components/ReportForm*` |
| Builds | Rating + review form, allowed only for completed bookings (US-66–68) | Reviews on station page + average (US-69), public host profile (US-70), report a problem with reason (US-71, 72) |

DB: `reviews` (booking_id unique, rating 1–5, comment), `reports` (reporter_id, station_id,
reason enum, description, status `open|reviewing|resolved|dismissed`).

## Stage 9: Notifications

Stories: US-73 … US-79

| | A | B (DB) |
|---|---|---|
| Owns | `app/notifications*`, `components/NotificationBell*` | `supabase/` |
| Builds | Notifications list, open → booking, mark as read, unread badge (US-73, 79) | `notifications` table + triggers on booking insert/status change (US-74–77), reminder job with pg_cron (US-78) |

DB: `notifications` (user_id, type, booking_id, read_at). In-app only; push notifications are out of scope.

## Stage 10: Messaging

Stories: US-89 … US-95

| | A (DB) | B |
|---|---|---|
| Owns | `supabase/`, `app/messages/[id]*`, `lib/messages.ts` | `app/messages/index*`, Contact Host buttons in `app/station/[id]*` and `app/booking/[id]*` |
| Builds | Conversation screen with live messages via Supabase Realtime (US-90), booking card on top (US-92), read state (US-93) | Messages list with unread counts (US-91), Contact Host entry points (US-89), new-message notification (US-94), report message (US-95) |

DB: `conversations` (driver_id, host_id, booking_id, unique per booking), `messages`
(conversation_id, sender_id, body, read_at). RLS: only the two participants can read or write.
Realtime enabled on `messages`. Notifications and reports reuse the stage 8–9 tables.

## Stage 11: Admin

Stories: US-80 … US-88

| | A (DB) | B |
|---|---|---|
| Owns | `supabase/`, `app/admin/index*`, `app/admin/users*` | `app/admin/stations*`, `app/admin/reports*` |
| Builds | Admin role + dashboard counts (US-80), users list/details/suspend (US-81–83) | Stations list (US-84), reports review (US-85), warn/suspend/reactivate station (US-86–88) |

DB: `profiles.role` (`user|admin`), `profiles.suspended_at`, `station_warnings`; admin-only RLS
via `is_admin()` helper.

## Stage 12: Polish, tests, submission

| | A | B |
|---|---|---|
| Builds | Seed data for demo, database tests for RLS and booking overlap | UI pass on phone sizes, README and demo script, final deploy |

## Not in the user stories (decide later)

- Payment (the old architecture had a simulated payment step; no story asks for it).
- Identity verification and `trust_features` toggles (from the original research idea).

Add them as new stories when decided; see "Adding or changing stories" in CONTRIBUTING.md.
