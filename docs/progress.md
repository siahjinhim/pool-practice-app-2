# Progress

Read [brief.md](brief.md) first, then this page. Ticked items were built and tried, not only written.

## Checklist

### Repo
- [x] New public repo: https://github.com/siahjinhim/pool-practice-app-2
- [x] GPL-3.0 licence, `.gitignore`, brief saved, commits use the GitHub no-reply address
- [ ] README with beginner setup
- [ ] Checks on every push. GitHub sign-in lacks the `workflow` permission, so the file will be `docs/ci-workflow.yml.txt`

### Phase 1: shared table
- [x] Table to scale, balls 1 to 10, drag, tap, remove, frozen balls, no overlaps
- [x] Undo, redo, clear, saved layouts
- [ ] Browser tests with mouse and touch

### Phase 2: shot helper
- [x] Physics engine behind `simulate()`, all rules of section 4.5 tested
- [x] Recommender with pots, 1-rail and 2-rail kicks, legal hits, and "none found"
- [x] Dotted path, landing area, ghost ball, spin, power, reason, two-ball plan
- [x] Runs in a Web Worker
- [ ] Final `docs/shot-review.md` with my notes on each picture

### Phase 2: drill planner
- [x] Draw, edit, duplicate, delete, search, filter, practice log, pictures, export, import
- [ ] Unit tests and browser tests

### Phase 3
- [x] 10 starter drills
- [ ] Photo tracing
- [ ] Accounts, invites, sharing, admin, backups
- [ ] Database rules tested
- [ ] Moving local drills into the account
- [ ] Phone layout checked
- [ ] Home screen install
- [ ] `docs/setup-online.md`

### Finish line
- [ ] Every check passes from a fresh clone
- [ ] Every main flow used by hand at phone and computer sizes
- [ ] Two clean bug-hunting passes in a row
- [ ] `docs/morning-report.md`

## Decisions

- **Repo name.** `pool-practice-app` and `pool-practice-app-web` were already taken by other repos, so this one is `pool-practice-app-2`.
- **Rail physics.** The engine's own rail models are tuned for carom tables, and one of them can add energy. I used the Stronge model from the same project because it never does.
- **Cloth and balls.** Sliding friction 0.2, rolling friction 0.013, ball bounce 0.925. These are typical published values for pool, not measurements of your table.
- **Power scale.** Each step is 35% faster than the last, from 0.55 m/s at 1 to 8 m/s at 10.
- **Shot choice.** Every candidate gets a cost in "difficulty points". All the weights are in `src/shots/weights.ts`.
- **Kicks and legal hits** show no plan for later balls, because their result is too uncertain.
- **Phones** show the table on its end, so the balls are about twice as big. Pocket names change to match.
- **Browser tests use Google Chrome**, because Windows on this PC blocks the browser that Playwright downloads.

## Known bugs

None open.

## Next step

Photo tracing, then accounts.
