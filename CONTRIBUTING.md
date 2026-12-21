# How we work

Two people. The plan is in [docs/WORKPLAN.md](docs/WORKPLAN.md); its order is a recommendation, not a gate.

## Permissions

**Shahar and Yagel have the same full permissions.** Each of them may do everything in this project without
asking the other or waiting for approval:

- change any file or folder, including ones the plan lists under the other person
- push and merge to `main`, and merge any pull request
- write database migrations and apply them to the cloud
- add packages, add or change stories, and edit the plan and these rules
- work on a later stage before an earlier one is done, or on something that is not in the plan at all

An AI assistant working for either of them needs only that person's go-ahead, never the other's.
If the request is ahead of the plan or not in it, the assistant does it and does not stop to ask because of the plan.
If it depends on something that isn't built yet, it says so and builds the missing part too. Afterwards it updates the plan.
The A/B split in WORKPLAN says who plans to build what, so you don't both edit the same file at once. It is not a permission.

## Branches

- `main` is always working and is what the live site runs.
- One branch per person per stage: `stage-<n>/<a|b>-<short-name>`, e.g. `stage-2/a-add-station`.
- Start every branch from the latest `main`:

```bash
git checkout main && git pull && git checkout -b stage-2/a-add-station
```

## Pull requests

- For a bigger change, open a PR into `main` when your part works. There are no preview links: test locally with `npm start`.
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

- Either person may write and apply migrations. Pull `main` first, so you see the other's latest ones.
- Create files with the CLI so names never clash:

```bash
npx supabase migration new add_stations
```

- Never edit a migration that is already on `main`; add a new one instead.
- Apply to the cloud after the change is on `main`: `npx supabase db push`.

## Code layout

- `app/` screens (Expo Router). Each stage section in WORKPLAN says who plans to work in which folders.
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
- Ask it to change only what the task needs. If that includes files the other person is working on now, tell them.
- Before you push to `main` or merge: pull the latest `main`, run `npm run typecheck`, click through the stories,
  and read the diff yourself so you know what changed.

## Adding or changing stories

1. Add the story to the list with the next free ID (`US-89`, …). Never reuse an ID.
2. Put it in a stage in WORKPLAN: the current stage or a later one, your choice.
3. If it changes the database, note the table change in that stage section.
4. Commit as `docs: add US-89 to stage 6`.
