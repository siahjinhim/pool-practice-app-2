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

type Shot = {
  /** The layout this advice is for. */
  layout: Layout
  target: ObjectBallId
  strike: CueStrike
  aimAngle: number
  ghost: Point
  simulation: Simulation
  /** Outline of where the cue ball is likely to stop. */
  landing: Point[]
  railsBeforeContact: number
  /** Up to two later shots. */
  plan: PlanStep[]
  /** What to expect after this shot when there is no full plan. */
  planNote: string | null
}

export type PotSuggestion = Shot & { kind: "pot"; pocket: PocketId; cutDegrees: number }
/** "hit" is a legal hit only, used when the ball can be reached but not potted. It may still drop a ball as a bonus. */
export type HitSuggestion = Shot & { kind: "kick" | "hit"; pocket: PocketId | null }
export type Suggestion = PotSuggestion | HitSuggestion

export type Advice = { kind: "suggestion"; suggestion: Suggestion } | { kind: "none"; message: string }
