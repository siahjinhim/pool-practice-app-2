# Progress

Read [brief.md](brief.md) first, then this page. Ticked items were built and tried, not only written.

## Checklist

### Repo
- [x] New public repo: https://github.com/siahjinhim/pool-practice-app-2
- [x] GPL-3.0 licence, `.gitignore`, brief saved, commits use the GitHub no-reply address
- [x] README with beginner setup
- [ ] **Blocked:** checks on every push. The GitHub sign-in lacks the `workflow` permission, so the file is saved as `docs/ci-workflow.yml.txt`. It has never run on GitHub. The same checks run on this computer with `npm run check`.

### Phase 1: shared table
- [x] Table to scale, balls 1 to 10, drag, tap, remove, frozen balls, no overlaps
- [x] Undo, redo, clear, saved layouts
- [x] Browser tests at phone and computer sizes

### Phase 2: shot helper
- [x] Physics engine behind `simulate()`, all rules of section 4.5 tested
- [x] Recommender with pots, 1-rail and 2-rail kicks, legal hits, and "none found"
- [x] Dotted path, landing area, ghost ball, spin, power, reason, two-ball plan
- [x] Runs in a Web Worker
- [x] `docs/shot-review.md` with 26 layouts and my note on each picture

### Phase 2: drill planner
- [x] Draw, edit, duplicate, delete, search, filter, practice log, pictures, export, import
- [x] Unit tests and browser tests

### Phase 3
- [x] 10 starter drills
- [x] Photo tracing from end and side photos, tested with generated photos
- [x] Accounts, invites, sharing, admin and backups, tested with a stand-in for Supabase
- [x] Database rules tested on a real Postgres (PGlite)
- [x] Moving drills from this device into the account
- [x] Phone layout, upright and on its side
- [x] Home screen install, and opening without internet
- [x] `docs/setup-online.md`
- [ ] **Blocked:** the real Supabase project, Google sign-in and hosting need your accounts

### Finish line
- [x] Every check passes from a fresh clone
- [x] Every main flow used at phone and computer sizes, with screenshots looked at
- [x] Two clean bug-hunting passes in a row
- [x] `docs/morning-report.md`

## Decisions

- **Repo name.** `pool-practice-app` and `pool-practice-app-web` were already taken by other repos, so this one is `pool-practice-app-2`.
- **Rail physics.** The engine's own rail models are tuned for carom tables, and one of them can add energy. I used the Stronge model from the same project because it never does.
- **Cloth and balls.** Sliding friction 0.2, rolling friction 0.013, ball bounce 0.925. These are typical published values for pool, not measurements of your table.
- **Power scale.** Each step is 35% faster than the last, from 0.55 m/s at 1 to 8 m/s at 10.
- **Shot choice.** Every candidate gets a cost in "difficulty points". All the weights are in `src/shots/weights.ts`.
- **Kicks and legal hits** show no plan for later balls, because their result is too uncertain.
- **Phones** held upright show the table on its end, so the balls are about twice as big. Pocket names change to match.
- **Browser tests use Google Chrome**, because Windows on this PC blocks the browser that Playwright downloads.
- **Hosting.** `docs/setup-online.md` uses GitHub Pages, because the code is already on GitHub and it is free for public repos.
- **Invites** work only for a Google account whose email address Google has checked.
- **Removed members** lose access at once. Their drills are kept, so a new invite brings everything back. An admin can still delete the drills they shared.
- **The admin's backup** holds every drill and picture, private ones included, but no practice history. The Club page tells members this.
- **Traced photos** are attached to a drill only when you tick the box.

## How things were tested

- **Photo tracing accuracy.** From the end view, with taps up to 3 pixels off, balls landed a median of 1.1 cm from the right place, 90% within 3.0 cm, and 5.9 cm at worst. The test asks for a median under half a ball's width and 90% under one ball's width.
- **Club features.** The browser tests use a stand-in for Supabase that passes every request to a real Postgres with the real migration file. Docker is not needed.
- **Database rules.** I broke seven rules on purpose, one at a time, and a test caught each one.

## Not tested, because it needs your accounts or devices

Real Supabase, real Google sign-in, real storage limits, GitHub Actions, GitHub Pages, a real phone, and photos of a real table.

## Bug-hunting passes

1. Found and fixed: a one-rail kick could be called a two-rail kick when both balls were frozen to the same rail; a double click made two copies of a drill; on a phone held sideways the answer was below the table.
2. Found and fixed: two tabs opened together on a first visit doubled the starter drills; blocked browser storage gave an unclear message; a paused club server showed raw web code.

3. Nothing serious. Small fixes: dates now show the month as a word, and "already a member" is shown without technical words.
4. Nothing serious. One help step was reworded.

Pass 1 used 1,200 random tables, and passes 3 and 4 used 600 new ones each. Passes 3 and 4 also used thousands of random taps, drags and reloads at five screen setups.

## Known bugs

None open.
