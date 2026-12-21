# Architecture

Peer-to-peer EV charger sharing app. Hosts list private chargers; drivers find and book them.
**The build order now lives in [WORKPLAN.md](WORKPLAN.md)** (stages from [USER_STORIES.md](USER_STORIES.md)); the phase table below is the original plan. This document is the design reference. Anything marked **Decision** is a default that
can be changed before the phase that needs it.

## 1. System overview

```mermaid
flowchart LR
  subgraph Phone["Expo app (Expo Go / APK)"]
    UI[Screens - Expo Router]
    SB[lib/supabase.ts - anon key]
    Map[Google Maps]
  end

  subgraph Supabase
    Auth[Auth]
    REST[PostgREST - tables with RLS]
    RPC[RPC functions - search_chargers, create_booking]
    EF[Edge Functions - pay-booking, submit-review]
    RT[Realtime - bookings]
    DB[(Postgres + PostGIS)]
    Cron[pg_cron - complete_finished_bookings]
    Storage[Storage - avatars, charger photos]
  end

  GMAPS[Google Maps Platform]

  UI --> SB
  SB --> Auth & REST & RPC & EF & RT & Storage
  Map --> GMAPS
  REST & RPC --> DB
  EF -->|service role, server only| DB
  Cron --> DB
  DB --> RT
```

Rules that hold everywhere:

- The app only ever holds the **anon key** and the user's session. Privileged keys exist only
  inside Edge Functions (as Supabase secrets).
- **Every table has RLS enabled.** Clients read through RLS; anything that changes money,
  booking status or trust data goes through an RPC or Edge Function, never a direct insert.
- **Prices and availability are computed on the server.** The client never sends a price.
- **The exact address is private** until a booking is paid. Search returns only an approximate
  location.

## 2. Tech stack

| Layer | Choice |
|---|---|
| Client | Expo (React Native), Expo Router, TypeScript |
| Maps | Google Maps Platform only: Maps JavaScript (web), Places (New), Routes. Key restricted by site and API |
| Backend | Supabase: Postgres 17 + PostGIS, Auth, Storage, Edge Functions (Deno), Realtime, pg_cron |
| Payments | Simulated in `pay-booking`; no card data, no provider |
| Environments | Local (Supabase CLI + Docker) and one cloud project |
| UI language | English |

## 3. Repository layout (target)

```
app/
  _layout.tsx              session gate: (auth) vs (tabs)
  (auth)/                  sign-in, sign-up
  (tabs)/
    index.tsx              Find: map + search (driver)
    bookings.tsx           My bookings (driver + host)
    host.tsx               My chargers (host)
    profile.tsx            Profile, sign out
  charger/[id].tsx         Charger details + book
  charger/new.tsx          Register charger (host)
  charger/[id]/edit.tsx    Edit charger + availability
  booking/[id].tsx         Booking details, pay, review
lib/
  supabase.ts              single client
  database.types.ts        generated: supabase gen types typescript
  api/                     thin typed wrappers per feature (chargers.ts, bookings.ts, ...)
  hooks/                   useSession, useTrustFeatures, useBookingRealtime
components/                small shared UI (FormField, ErrorText, MapPicker)
supabase/
  config.toml
  migrations/              0001_profiles.sql, 0002_chargers.sql, ...
  functions/               pay-booking/, submit-review/
  seed.sql                 demo hosts, chargers, bookings
  tests/                   pgTAP tests (RLS, overlap)
docs/
  ARCHITECTURE.md
```

## 4. Data model

```mermaid
erDiagram
  profiles ||--o{ chargers : hosts
  chargers ||--|| charger_private : "exact address"
  chargers ||--o{ availability_windows : has
  chargers ||--o{ bookings : receives
  profiles ||--o{ bookings : "books (driver)"
  bookings ||--o| payments : "paid by"
  bookings ||--o{ reviews : "reviewed in"
  profiles ||--o{ identity_verifications : submits
```

### profiles (phase 1, done)
| column | type | notes |
|---|---|---|
| id | uuid PK | = auth.users.id, cascade delete |
| full_name | text not null | from sign-up metadata, else `'unknown'` |
| avatar_url | text | Storage path |
| identity_verified | boolean | set only by server (phase 8) |
| created_at | timestamptz | |

### chargers (phase 2)
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| host_id | uuid → profiles | owner |
| title | text not null | |
| description | text | |
| connector_type | enum `connector_type` | **Decision:** `type2`, `ccs2`, `chademo` |
| power_kw | numeric(5,1) > 0 | |
| price_per_hour | numeric(8,2) ≥ 0 | **Decision:** hourly pricing, ILS |
| approx_location | geography(Point) | exact point snapped/jittered ~300 m, shown to everyone |
| city | text | for display |
| is_active | boolean default true | host can hide it |
| created_at | timestamptz | |

GiST index on `approx_location`.

### charger_private (phase 2)
| column | type | notes |
|---|---|---|
| charger_id | uuid PK → chargers | cascade delete |
| exact_location | geography(Point) | from the host map picker |
| address | text | street, number, access notes |

Split out so RLS can hide it: readable by the host, and by a driver who has a `paid`,
`active` or `completed` booking on that charger.

### availability_windows (phase 2)
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| charger_id | uuid → chargers | |
| weekday | smallint 0-6 | 0 = Sunday |
| start_time / end_time | time | end > start; overnight = two rows |

**Decision:** weekly recurring windows only (no one-off exceptions in the MVP).

### bookings (phase 4)
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| charger_id | uuid → chargers | |
| driver_id | uuid → profiles | |
| period | tstzrange not null | `[start, end)` |
| status | enum `booking_status` | see state machine |
| total_price | numeric(10,2) | computed by `create_booking` |
| created_at | timestamptz | |

Overlap is prevented in the database:

```sql
exclude using gist (charger_id with =, period with &&)
  where (status in ('pending_payment', 'paid', 'active'))
```

(needs `btree_gist`).

### payments (phase 5)
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| booking_id | uuid unique → bookings | |
| amount | numeric(10,2) | copied from booking |
| status | text | `succeeded` / `failed` (simulated) |
| created_at | timestamptz | |

No card numbers, ever. The client sends only `booking_id`.

### reviews (phase 7)
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| booking_id | uuid → bookings | |
| author_id / target_id | uuid → profiles | driver ↔ host, both directions |
| rating | smallint 1-5 | |
| comment | text | |
| created_at | timestamptz | unique (booking_id, author_id) |

### trust_features (phase 8)
| column | type | notes |
|---|---|---|
| key | text PK | `ratings`, `identity_check`, `profile_details` |
| enabled | boolean | |
| description | text | |

Readable by all authenticated users; changed only from the dashboard/SQL (research setting).

### identity_verifications (phase 8)
| column | type | notes |
|---|---|---|
| id | uuid PK | |
| user_id | uuid → profiles | |
| status | text | `pending` / `approved` / `rejected` (simulated) |
| created_at | timestamptz | |

Superseded by stage 1.5 in WORKPLAN.md (manual admin review, private bucket). Demo documents only. Approval flips `profiles.identity_verified`.

## 5. Booking lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending_payment: create_booking (RPC)
  pending_payment --> paid: pay-booking (Edge Function)
  pending_payment --> expired: pg_cron, not paid within 15 min
  pending_payment --> cancelled: driver cancels
  paid --> cancelled: driver or host cancels before start
  paid --> active: pg_cron, start time reached
  active --> completed: pg_cron, end time reached
  completed --> [*]
  cancelled --> [*]
  expired --> [*]
```

- Exact address becomes visible at `paid`.
- Reviews are allowed only at `completed`.
- Every status change is pushed to both the driver and the host through Realtime.

## 6. Server logic

| Name | Kind | Phase | What it does |
|---|---|---|---|
| `handle_new_user` | trigger | 1 | creates `profiles` row on sign-up |
| `search_chargers(lat, lng, radius_km, start, end)` | RPC, `security invoker` | 3 | active chargers within radius whose availability covers `[start, end)` and with no overlapping booking; returns approx location, price, rating, host trust info |
| `create_booking(charger_id, start, end)` | RPC, `security definer` | 4 | validates window + availability, computes `total_price`, inserts `pending_payment`; the exclusion constraint rejects overlaps |
| `cancel_booking(booking_id)` | RPC | 4 | allowed transitions only |
| `pay-booking` | Edge Function | 5 | checks caller is the driver and status is `pending_payment`, writes `payments`, sets `paid` |
| `complete_finished_bookings` | pg_cron, every minute | 6 | `pending_payment`→`expired`, `paid`→`active`, `active`→`completed` |
| `submit-review` | Edge Function | 7 | checks booking is `completed` and caller is a party to it, one review per side |
| `verify-identity` | Edge Function | 8 | simulated approval, sets `identity_verified` |

## 7. Access rules (RLS summary)

| Table | select | insert | update | delete |
|---|---|---|---|---|
| profiles | authenticated | trigger only | own row | cascade |
| chargers | authenticated (active, or own) | host = self | own | own |
| charger_private | host, or driver with paid/active/completed booking | host = self | own | cascade |
| availability_windows | authenticated | charger owner | charger owner | charger owner |
| bookings | driver or host of the charger | RPC only | RPC / Edge Function only | none |
| payments | driver of the booking | Edge Function only | none | none |
| reviews | authenticated | Edge Function only | none | none |
| trust_features | authenticated | none | none | none |
| identity_verifications | own | Edge Function only | none | none |

## 8. Client

- **Navigation:** `(auth)` stack when signed out; `(tabs)` with Find, Bookings, Host, Profile
  when signed in. Detail screens are stack routes outside the tabs.
- **Roles:** one account can be both driver and host. **Decision:** any user can list a
  charger; the Host tab is always visible.
- **Data access:** screens call typed functions in `lib/api/*`, never `supabase.from(...)`
  directly. Types come from `supabase gen types typescript`.
- **State:** React state + hooks; no state library.
- **UI:** plain React Native components; no UI library.
- **Trust toggles:** `useTrustFeatures()` loads `trust_features` once; screens hide ratings,
  verification badges or profile details when the feature is off.

## 9. Environments and configuration

| | Local | Cloud |
|---|---|---|
| Database | Supabase CLI in Docker | project `jlpzxstefpgilfxamnzr` (Central EU, Frankfurt) |
| API URL | `http://<LAN IP>:55321` (54321 is taken on the dev machine) | `https://jlpzxstefpgilfxamnzr.supabase.co` |
| Schema | `npm run db:reset` | `npx supabase db push` |
| Email confirmation | off | **Decision pending:** off for the demo |

The app reads `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY` from `.env`
(git-ignored). Switching environment = changing `.env` and restarting Expo with `--clear`.

### Push notifications (one-time setup)

1. `npx web-push generate-vapid-keys`. Public key -> `EXPO_PUBLIC_VAPID_PUBLIC_KEY` in `.env` and in the web host.
2. `npx supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=mailto:... PUSH_WEBHOOK_SECRET=<random>`
3. `npx supabase functions deploy send-push --no-verify-jwt`
4. Dashboard -> Database -> Webhooks: on INSERT into `public.notifications`, call the `send-push` Edge Function
   with header `x-push-secret: <PUSH_WEBHOOK_SECRET>`.

## 10. Testing

- **Database (pgTAP, `supabase test db`):** RLS per table with two users, overlap rejection,
  price calculation, status transitions, address visibility.
- **App:** `npm run typecheck` on every commit; manual test script per phase on a phone.
- **Seed:** `seed.sql` with 2 hosts, ~10 chargers around Tel Aviv, and bookings in every
  status for demos.

## 11. Phase plan

| Phase | Delivers | Main pieces |
|---|---|---|
| 1 ✅ | Auth + profiles | `0001_profiles.sql`, auth screens |
| 2 | Host registers chargers | `chargers`, `charger_private`, `availability_windows`, PostGIS, map picker, Host tab |
| 3 | Driver search | `search_chargers`, map with markers, charger details |
| 4 | Booking | `bookings` + exclusion constraint, `create_booking`, `cancel_booking`, Bookings tab |
| 5 | Simulated payment | `payments`, `pay-booking`, address reveal |
| 6 | Live status | Realtime subscription, `pg_cron` job |
| 7 | Reviews | `reviews`, `submit-review`, ratings in search |
| 8 | Trust features | `trust_features`, `identity_verifications`, `verify-identity`, UI toggles |
| 9 | Delivery | pgTAP tests, seed data, docs, EAS APK |

## 12. Open decisions

1. Pricing unit: per hour (default) or per kWh.
2. Connector list: Type 2, CCS2, CHAdeMO (default).
3. Who can host: any user (default).
4. Charger photos: later (default), via Storage when added.
5. Cloud email confirmation: off for the demo (default).
6. Approximate location radius: ~300 m (default).
7. Payment window before a booking expires: 15 minutes (default).
