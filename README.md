# Pool Practice

A free web app for practising 9-ball and 10-ball. It has two main parts that share one virtual 9 ft table:

- **Shot helper.** Place the balls, and it suggests the easiest sensible shot: where to aim, the spin, the power, the cue ball's dotted path and a rough plan for the next two balls. A physics simulation works out every line.
- **Drill planner.** Draw, save, find and practise drills, and keep a history of your results. Ten starter drills are included.

You can also copy a real table from a photo. Everything works on your own device without an account. An optional club version adds Google sign-in and sharing.

It is a practice tool, not for use during matches. Paths are approximate.

## Run it on your computer

You need two free programs:

1. [Node.js](https://nodejs.org), version 22.12 or newer. Choose the LTS installer and accept the defaults.
2. [Git](https://git-scm.com/downloads), to download the project.

Then open a terminal (on Windows, press Start and type `PowerShell`) and run these lines one at a time:

```sh
git clone https://github.com/siahjinhim/pool-practice-app-2.git
cd pool-practice-app-2
npm install
npm run dev
```

Open the address it prints, normally `http://localhost:5173`. Press Ctrl+C in the terminal to stop it.

If PowerShell says that running scripts is disabled, type `npm.cmd` instead of `npm`.

**Try it on your phone.** Connect the phone to the same Wi-Fi. Run `npm run dev -- --host` and open the "Network" address on the phone. Installing to the home screen needs the online version.

Your drills are stored by the browser, separately for each web address. Use **Export my drills** to keep a copy.

## Put it online for a club

Follow [docs/setup-online.md](docs/setup-online.md).

## For anyone changing the code

| Command | What it does |
| --- | --- |
| `npm run check` | Every check below, in order |
| `npm run typecheck` | Finds type mistakes |
| `npm run lint` | Finds risky code, and keeps the parts of the app separate |
| `npm test` | Tests the physics, shot choice, drills, photo maths and database rules |
| `npm run test:browser` | Builds the app and uses it in Chrome at computer and phone size |
| `npm run build` | Makes the online version in `dist` |
| `npm run shot-review` | Redraws the example shots in [docs/shot-review.md](docs/shot-review.md) |

The browser tests and `shot-review` need Google Chrome installed.

The code is in `src`:

- `table`: the virtual table, ball placement and storage. It knows nothing about the other parts.
- `drills`: the drill planner. It does not use the physics.
- `physics`: the simulation, behind one function in `simulate.ts`.
- `shots`: the shot helper. Every weight that decides what "easiest" means is in `weights.ts`.
- `trace`: copying a table from a photo.
- `club`: accounts, sharing and admin. Its rules are in `supabase/migrations`.

[docs/progress.md](docs/progress.md) lists what is done and the decisions behind it. [docs/brief.md](docs/brief.md) is the original brief.

## Licence and credit

This project is free software under the [GNU General Public License v3.0](LICENSE).

The ball physics is adapted from [tailuge/billiards](https://github.com/tailuge/billiards) by tailuge, also under GPL-3.0. [src/physics/engine/README.md](src/physics/engine/README.md) lists what was changed.
