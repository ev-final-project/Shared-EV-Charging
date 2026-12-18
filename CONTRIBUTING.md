# How we work

Two people, one stage at a time. The plan is in [docs/WORKPLAN.md](docs/WORKPLAN.md).

## Branches

- `main` is always working and is what the live site runs. Shahar and Yagel have the same permissions:
  both may push and merge to it, without the other's approval.
- One branch per person per stage: `stage-<n>/<a|b>-<short-name>`, e.g. `stage-2/a-add-station`.
- Start every branch from the latest `main`:

```bash
git checkout main && git pull && git checkout -b stage-2/a-add-station
```

## Pull requests

- For a bigger change, open a PR into `main` when your part works. Vercel posts a preview link on the PR: test there.
- Merge your own PR when it works. A review by the other person is welcome, not required. Keep PRs small; split a stage into several PRs if needed.
- PR title = what it does; description lists the user stories it covers (`US-44, US-45`).

## Commits

Short, one change each: `feat: add station form`, `fix: price rounding`, `docs: update workplan`.

Each person commits from their own computer with their own Git identity, so GitHub shows who
built what:

```bash
git config user.name "Your Name" && git config user.email "you@example.com"
```

When you work on something together (one keyboard), the one committing adds the other as co-author
on the last line of the message:

```
feat: add booking approval

Co-authored-by: Partner Name <partner@example.com>
```

## Database changes

- Only the stage's DB owner (see WORKPLAN) writes migrations.
- Create files with the CLI so names never clash:

```bash
npx supabase migration new add_stations
```

- Never edit a migration that is already on `main`; add a new one instead.
- Apply to the cloud after the change is on `main`: `npx supabase db push`.

## Code layout

- `app/` screens (Expo Router). Each stage section in WORKPLAN says which folders belong to whom.
- `lib/` data access and helpers. Screens call functions in `lib/`, not `supabase.from()` directly.
- `components/` UI shared by more than one screen.
- `supabase/migrations/` database schema; `supabase/seed.sql` demo data.

### New files

- **Agree on the name first.** Before creating a file, an AI assistant proposes its folder, name and purpose,
  and the person it works for (Shahar or Yagel) decides.
- **Group by topic, with the same folder name everywhere.** Admin, for example: `app/admin/` (screens),
  `components/admin/` (UI parts), `lib/admin/` (data access). In `app/` the file name is also the page URL.
- **Start each new file with a short comment in Hebrew:** what it does and which story it covers.

## Working with an AI assistant (vibe coding)

- Give it the stage section from WORKPLAN and the story IDs, not the whole plan.
- Ask it to touch only your folders for that stage.
- Before you push to `main` or merge: pull the latest `main`, run `npm run typecheck`, click through the stories,
  and read the diff yourself so you know what changed.

## Adding or changing stories

1. Add the story to the list with the next free ID (`US-89`, …). Never reuse an ID.
2. Put it in a stage in WORKPLAN: the current stage only if both agree, otherwise a later one.
3. If it changes the database, note the table change in that stage section.
4. Commit as `docs: add US-89 to stage 6`.
