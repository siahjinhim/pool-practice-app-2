# Morning report

All three phases are built, and the app works on this computer without any account. Four things need you: GitHub's automatic checks, the Supabase project, Google sign-in and hosting.

## 1. The repo, and how to run the app

Repo: https://github.com/siahjinhim/pool-practice-app-2

On this computer, everything is already installed. Open this project's folder in File Explorer, right-click an empty space, choose **Open in Terminal**, and type:

```sh
npm.cmd run dev
```

Open the address it prints. Use that exact address: your other project, `pool-practice-app`, was already running at http://localhost:5173, so this one started at http://localhost:5174. The page title of this one is "Pool Practice". Press Ctrl+C to stop it. For any other computer, follow the [README](../README.md).

## 2. What works, and how I checked it

| Part | How I checked it |
| --- | --- |
| Table: drag, tap, undo, frozen balls, saved layouts | Automatic tests, and screenshots at phone and computer sizes |
| Shot helper: pots, one-rail and two-rail kicks, legal hits, "none found" | Every suggestion was simulated again on 2,400 random awkward tables. In the 600 I timed, half the answers took under 0.2 seconds, and the slowest about 1 second |
| Physics rules in section 4.5 of your brief | 17 tests, all passing |
| Drills: draw, save, find, practise, pictures, export, import | A script clicked through making a whole drill at both sizes while I looked at the screenshots. I also tried damaged files and huge pictures |
| Photo tracing from an end or a side | Generated photos where the right answer is known. Balls landed about 1 cm off in a typical case |
| Club: invites, sharing, admin, backup, moving your drills | The real database rules ran on a real Postgres database, behind a stand-in for Supabase |
| Installing, and opening without internet | Automatic tests in Chrome |

From a fresh copy of the public repo, all 90 logic tests and 54 browser tests pass, along with the type checks, linting and the production build. I also ran four bug-hunting passes. The first two found six bugs, which I fixed and, where practical, covered with tests. The last two found nothing serious.

## 3. What doesn't work, is untested or is blocked

**Blocked, because it needs you**
- GitHub's automatic checks. The sign-in on this computer may not add workflow files. The file is ready, but it has never run on GitHub.
- The real Supabase project, Google sign-in and hosting.

**Not tested**
- Photos of a real table, with real lighting and a real phone lens.
- A real phone. I used Chrome set to phone sizes, so Safari on an iPhone is untested.
- Whether the simulated speeds and rails match your table. I used typical published values.

**Limits to know about**
- The app does not show how side spin pushes the cue ball off your aim line. It says so under the advice.
- It does not model raising your cue when the cue ball is against a rail.
- It does not judge push shots or double hits when two balls touch.

I know of no open bugs.

## 4. Decisions I made for you

- **Repo name.** `pool-practice-app` and `pool-practice-app-web` were taken by your other repos. I left those alone and used `pool-practice-app-2`.
- **Hosting.** The guide uses GitHub Pages, because it is free and your code is already on GitHub.
- **Phones held upright show the table on its end**, so the balls are bigger. Pocket names change to match.
- **Invites** work only for a Google account with that exact checked address.
- **Removed members** lose access at once, but their drills are kept in case you invite them back.
- **Your admin backup** includes members' private drills, but not their practice history. Members are told this.
- **Shot choice** uses a points score. Every number is in `src/shots/weights.ts`, and is easy to change.

The rest are in [progress.md](progress.md).

Outside this folder, the test tool downloaded a browser to `%LOCALAPPDATA%\ms-playwright`. The app does not use it, so you can delete that folder if you don't use Playwright elsewhere.

**One mistake of mine.** A test that presses random keys followed the GitHub link on the Help page. It then clicked and typed made-up text on GitHub's public sign-in pages. That browser was empty and signed out, so your account was not involved. I blocked all outside sites before running it again.

## 5. What you need to do, in order

1. **Check [shot-review.md](shot-review.md).** It has 26 pictures. Start with the ones marked "Please check". Tell me the numbers you disagree with, and what you would play instead.
2. Run the app and try a few layouts from your own games.
3. Try photo tracing on a real photo of your table.
4. When you want the club version, follow [setup-online.md](setup-online.md). Allow about an hour. Part 1 switches on the automatic checks.
5. Invite one friend first, before the whole club.
