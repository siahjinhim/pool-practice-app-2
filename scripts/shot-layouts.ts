import { CENTRE_LIMIT_X, CENTRE_LIMIT_Y, BALL_RADIUS } from "../src/table/geometry"
import type { BallId, Layout } from "../src/table/layout"

export type ExampleLayout = { name: string; layout: Layout }

const example = (name: string, balls: Partial<Record<BallId, readonly [number, number]>>): ExampleLayout => ({
  name,
  layout: {
    balls: Object.entries(balls).map(([id, [x, y]]) => ({
      id: id === "cue" ? "cue" : (Number(id) as BallId),
      position: { x, y },
    })),
  },
})

const D = 2 * BALL_RADIUS * 1.0001
const X = CENTRE_LIMIT_X
const Y = CENTRE_LIMIT_Y

/** Varied layouts used for the shot review page and for checking every recommendation. */
export const EXAMPLE_LAYOUTS: ExampleLayout[] = [
  example("Easy straight shot, one ball left", { cue: [-0.2, -0.1], 9: [0.5, 0.25] }),
  example("Straight in, next ball behind the cue ball", { cue: [0.1, 0], 1: [0.7, 0.3], 2: [-0.7, 0.1], 3: [-0.9, -0.4] }),
  example("Straight in, next ball up the table", { cue: [0.1, 0], 1: [0.62, 0.27], 2: [1.0, -0.35], 3: [0.2, -0.4] }),
  example("Short cut with a natural one-rail route", { cue: [0.35, 0.1], 1: [0.85, 0.25], 2: [0.5, -0.45], 3: [-0.6, 0.3] }),
  example("Nearly straight, next ball awkward", { cue: [0.35, -0.1], 1: [0.85, 0.25], 2: [0.5, -0.45], 3: [-0.6, 0.3] }),
  example("Side pocket shot", { cue: [-0.25, -0.35], 1: [-0.08, 0.2], 2: [0.6, 0.35], 3: [1.0, -0.3] }),
  example("Three-ball run-out", { cue: [-0.4, 0.2], 7: [-0.95, 0.35], 8: [-0.5, -0.4], 9: [0.6, -0.45] }),
  example("Two-ball finish with the cue ball close", { cue: [0.75, -0.2], 8: [0.95, -0.4], 9: [-0.9, 0.2] }),
  example("Ball frozen to the long rail", { cue: [0.1, 0.1], 1: [0.7, Y], 2: [0.4, -0.3], 3: [-0.5, -0.5] }),
  example("Ball frozen to the short rail", { cue: [0.7, -0.4], 1: [X, 0.15], 2: [0.2, 0.4], 3: [-0.8, -0.1] }),
  example("Cue ball frozen to the rail", { cue: [-0.3, -Y], 1: [0.3, 0.1], 2: [0.9, -0.1], 3: [-0.7, 0.4] }),
  example("Full nine-ball layout", { cue: [-0.9, 0], 1: [-0.5, 0.2], 2: [0.2, -0.3], 3: [0.8, 0.4], 4: [-0.2, 0.5], 5: [0.9, -0.2], 6: [-0.7, -0.5], 7: [0.1, 0.1], 8: [0.4, 0.5], 9: [0, -0.1] }),
  example("Full ten-ball layout", { cue: [0.9, 0.1], 1: [0.4, -0.35], 2: [-0.6, -0.2], 3: [-1.0, 0.3], 4: [0.1, 0.45], 5: [0.7, 0.4], 6: [-0.3, 0.15], 7: [0.2, 0.05], 8: [-0.9, -0.45], 9: [1.1, -0.3], 10: [-0.1, -0.5] }),
  example("Obvious scratch to avoid", { cue: [0.43, -0.1], 1: [1.0, 0.4], 2: [0.1, -0.35] }),
  example("Ball hanging in the corner", { cue: [0.2, -0.3], 1: [1.21, 0.57], 2: [0.6, -0.45], 3: [-0.4, 0.2] }),
  example("Near pocket blocked, use another", { cue: [0.2, 0.1], 1: [0.7, 0.2], 2: [1.02, 0.46], 3: [0.1, -0.4] }),
  example("Long shot down the rail", { cue: [-1.0, -0.3], 1: [0.6, -0.5], 2: [0.2, 0.3], 3: [0.9, 0.1] }),
  example("Thin cut", { cue: [0.3, 0.3], 1: [0.75, 0.05], 2: [0.2, -0.4], 3: [-0.9, 0.2] }),
  example("One-rail kick, hidden behind a wall", { cue: [-0.8, 0], 1: [0.5, 0], 2: [-0.5, 0], 3: [-0.5, D], 4: [-0.5, -D] }),
  example("One-rail kick to a ball near the rail", { cue: [-0.9, 0.35], 1: [0.4, 0.5], 2: [-0.55, 0.39], 3: [-0.3, 0.42], 4: [0.8, -0.2] }),
  example("Two-rail kick, both simple rails shut off", { cue: [-1.1, 0.5], 1: [1.0, -0.45], 2: [-0.95, 0.42], 3: [-0.95, 0.5], 4: [-1.1, 0.38], 5: [-1.0, 0.36], 6: [0.95, -0.36], 7: [0.88, -0.45] }),
  example("Seen but not pottable", { cue: [-0.8, 0], 1: [1.0, 0.45], 2: [0.9, 0.35], 3: [1.15, 0.35] }),
  example("Balls frozen together", { cue: [-0.2, 0.1], 1: [0.4, 0.2], 2: [0.4 + D, 0.2], 3: [0.9, -0.4] }),
  example("Cue ball frozen to the object ball", { cue: [0.5, 0.2], 1: [0.5 + D * 0.91, 0.2 + D * 0.4146], 2: [0.1, -0.4], 3: [-0.8, 0] }),
  example("Next ball at the far end", { cue: [0.7, 0.2], 1: [1.0, 0.45], 2: [-1.0, 0.4], 3: [-0.8, -0.3] }),
  example("Last ball, close to the rail", { cue: [0.9, 0.5], 10: [0.2, 0.55] }),
]
