# Physics engine

This folder is adapted from [tailuge/billiards](https://github.com/tailuge/billiards) by tailuge, commit `8de2f6da2350857ed2c8886eb583b7024cc456df`, licensed under GPL-3.0.

Only the simulation was taken (upstream `src/model`). The game, 3D view and networking were left out.

| File here | Upstream source | What changed |
| --- | --- | --- |
| `vector3.ts` | Uses of three.js `Vector3` | A small class with the same method names, so three.js is not needed |
| `constants.ts` | `physics/constants.ts` | Fixed values for a 9 ft pool table instead of changeable globals |
| `motion.ts` | `physics/physics.ts`, `ball.ts` | Same sliding, rolling and spin-decay model. Each step is solved exactly, so the step size matters less |
| `strike.ts` | `physics/physics.ts` (`cueStrike`, `cueToSpin`) | Level cue only |
| `collision.ts` | `physics/collision.ts`, `physics/collisionthrow.ts` | Ignores balls that are already moving apart. No bounce at tiny speeds |
| `cushion.ts` | `physics/stronge.ts`, `physics/cushion.ts`, `physics/knuckle.ts` | Uses upstream's Stronge rail model instead of its default Han model. Ignores balls already leaving the rail |
| `table.ts` | `table.ts` | Finds the earliest contact inside each step, moves balls to it, then resolves it |

Pocket proportions (`src/table/geometry.ts`) come from upstream's `PocketGeometry`.

## Why these values

- **Rail model.** Upstream's default is tuned for carom and assumes the rail touches the ball almost at its centre height. Its Mathavan option gained energy in 200,000 random bounces (up to 148 times). Stronge never gained energy, and a square-on rolling ball keeps 56% of its speed once it settles, which is realistic for pool.
- **Sliding friction 0.2.** Upstream's 0.126 is a carom value. Pool cloth is usually measured near 0.2.
- **Rolling friction 0.013.** The brief suggested 0.01 as a starting value. Upstream divides this by the square root of 2, so 0.013 slows a ball at 0.09 m/s², which matches a medium cloth.

## Cross-check against upstream

134 random two-ball shots were played in this version and in the original code with the same constants and the Stronge rail model. The cue ball's finishing position differed by a median of 1.8 cm and by 3.8 cm at the 90th percentile. The gap does not shrink with a finer step. It comes from upstream switching to rolling early, at 0.05 m/s of slip.
