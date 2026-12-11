import type { Simulation } from "../physics/simulate"
import type { PocketId, Point } from "../table/geometry"
import type { Layout, ObjectBallId } from "../table/layout"
import type { CueStrike } from "../table/strike"

/** A later shot in the rough plan, simulated from where the previous one should leave the balls. */
export type PlanStep = {
  target: ObjectBallId
  pocket: PocketId
  ghost: Point
  simulation: Simulation
}

export type Suggestion = {
  /** "hit" is a legal hit only, used when the ball can be reached but not potted. */
  kind: "pot" | "kick" | "hit"
  /** The layout this advice is for. */
  layout: Layout
  target: ObjectBallId
  /** The pocket the target drops in. A kick or hit may drop it as a bonus. */
  pocket: PocketId | null
  strike: CueStrike
  aimAngle: number
  ghost: Point
  simulation: Simulation
  /** Outline of where the cue ball is likely to stop. */
  landing: Point[]
  railsBeforeContact: number
  reason: string
  /** Up to two later shots. */
  plan: PlanStep[]
  /** What to expect after this shot when there is no full plan. */
  planNote: string | null
}

export type Advice = { kind: "suggestion"; suggestion: Suggestion } | { kind: "none"; message: string }
