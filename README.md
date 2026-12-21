# Shared EV Charging

A peer-to-peer EV charger sharing mobile app (university final project).
Private charger owners (hosts) share their chargers with nearby drivers.

- Client: Expo (React Native) + Expo Router + TypeScript, English UI
- Backend: Supabase (Postgres, Auth, RLS), run locally with the Supabase CLI

Current status: phase 1 (auth and `profiles` table).

## Prerequisites

- Node.js LTS
- Docker Desktop (required by `supabase start`)
- Supabase CLI (or use it through `npx supabase`)
- Expo Go on your phone, on the same Wi-Fi network as your computer

## Run locally

```bash
npm install
npx supabase start
npm run db:reset
cp .env.example .env
npm start
```

After `npx supabase start`, put the printed API URL and anon key into `.env`.
On a phone, replace `127.0.0.1` in the URL with your computer's LAN IP
(for example `http://192.168.1.20:55321`), otherwise the phone cannot reach Supabase.
Then scan the QR code from `npm start` with Expo Go.

Only the anon key belongs in `.env`. Never put the secret (privileged) key in the app.

## Useful scripts

- `npm run typecheck`: TypeScript check
- `npm run deploy`: build the web app and upload it to Cloudflare (only when asked)
- `npm run db:reset`: re-apply all migrations in `supabase/migrations` and `supabase/seed.sql`

## Deployment

The site is deployed by hand, only when someone asks: `npm run deploy` builds the web app and uploads it to
Cloudflare Workers (https://shared-ev-charging.yagelsofer1.workers.dev). It needs `wrangler login` on that
machine and a filled `.env`, because the `EXPO_PUBLIC_*` values are baked into the build.

## Layout

```
app/(auth)/     sign-in and sign-up screens
app/(tabs)/     placeholder tabs (Find, My profile)
lib/supabase.ts Supabase client
supabase/       local config, migrations, seed
```

See [docs/WORKPLAN.md](docs/WORKPLAN.md) for the staged plan, [docs/USER_STORIES.md](docs/USER_STORIES.md) for the stories, [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the design and [CONTRIBUTING.md](CONTRIBUTING.md) for how we work.
