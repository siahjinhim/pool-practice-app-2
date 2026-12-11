import { simulate } from "../physics/simulate"
import type { Point } from "../table/geometry"
import { ballPosition, isLegalLayout, objectBalls, type Layout, type ObjectBallId } from "../table/layout"
import type { CueStrike } from "../table/strike"
import { withHumanErrors } from "./errors"
import { explainHit, explainKick, explainPlan, explainPot } from "./explain"
import { firstContact, wasPocketed } from "./judge"
import { directAims, searchDirectHits, searchKicks, type HitCandidate } from "./kicks"
import { landingArea } from "./landing"
import { addErrorCost, FULL_GRID, QUICK_GRID, searchPots, type PotCandidate, type Run } from "./potSearch"
import type { Advice, PlanStep, Suggestion } from "./suggestion"
import { WEIGHTS } from "./weights"

const CHECKED_WITH_ERRORS = 14
const LOOKED_AHEAD = 5

/** Suggest the easiest sensible shot on the lowest ball. */
export function recommend(layout: Layout): Advice {
  const none = (message: string): Advice => ({ kind: "none", message })
  const targets = objectBalls(layout).map((b) => b.id)
  const target = targets[0]
  if (!ballPosition(layout, "cue")) return none("Put the cue ball on the table first.")
  if (target === undefined) return none("Put at least one numbered ball on the table.")
  if (!isLegalLayout(layout)) return none("Two balls overlap, or one is off the table. Move them and try again.")

  if (directAims(layout, target).length > 0) {
    const pot = bestPot(layout, targets)
    if (pot) return { kind: "suggestion", suggestion: potSuggestion(layout, targets, pot) }
    const hit = searchDirectHits(layout, target)
    if (hit) return { kind: "suggestion", suggestion: hitSuggestion(layout, target, "hit", hit) }
  }
  const kick = searchKicks(layout, target)
  if (kick) return { kind: "suggestion", suggestion: hitSuggestion(layout, target, "kick", kick) }
  return none(`No legal shot on the ${target} was found, including one-rail and two-rail kicks.`)
}

const runFrom = (targets: readonly ObjectBallId[]): Run | null => {
  const [target, next, after] = targets
  return target === undefined ? null : { target, next: next ?? null, after: after ?? null }
}

type PotWithPlan = { pot: PotCandidate; plan: PlanStep[] }

function bestPot(layout: Layout, targets: readonly ObjectBallId[]): PotWithPlan | null {
  const run = runFrom(targets)
  if (!run) return null
  const checked = searchPots(layout, run, FULL_GRID)
    .slice(0, CHECKED_WITH_ERRORS)
    .map((c) => addErrorCost(layout, run, c, 8))
    .sort((a, b) => a.cost - b.cost)
  const easiest = checked[0]
  if (!easiest) return null
  if (run.next === null) return { pot: easiest, plan: [] }

  const similar = checked.filter((c) => c.cost <= easiest.cost + WEIGHTS.lookAhead.similarShots)
  const withPlans = similar.slice(0, LOOKED_AHEAD).map((pot) => {
    const { plan, cost } = planAhead(pot.simulation.finalLayout, targets.slice(1))
    return { pot, plan, cost: pot.cost + cost }
  })
  return withPlans.sort((a, b) => a.cost - b.cost)[0] ?? null
}

/** A quick, rougher search for the next two balls. */
function planAhead(layout: Layout, targets: readonly ObjectBallId[]): { plan: PlanStep[]; cost: number } {
  const plan: PlanStep[] = []
  let cost = 0
  let current = layout
  for (const [i, weight] of [WEIGHTS.lookAhead.second, WEIGHTS.lookAhead.third].entries()) {
    const run = runFrom(targets.slice(i))
    if (!run) break
    const best = searchPots(current, run, QUICK_GRID)[0]
    cost += weight * (best?.cost ?? 2 * WEIGHTS.position.noNextPot)
    if (!best) break
    plan.push({
      target: run.target,
      pocket: best.option.pocket,
      ghost: contactPoint(best.simulation, best.option.ghost),
      simulation: best.simulation,
    })
    current = best.simulation.finalLayout
  }
  return { plan, cost }
}

const contactPoint = (shot: PlanStep["simulation"], otherwise: Point): Point => firstContact(shot)?.at ?? otherwise

function landingFor(layout: Layout, strike: CueStrike, aimAngle: number, intended: Suggestion["simulation"]): Point[] {
  const stops = withHumanErrors(strike, aimAngle)
    .map((t) => simulate(layout, t.strike, t.aimAngle, { recordPaths: false }))
    .flatMap((shot) => ballPosition(shot.finalLayout, "cue") ?? [])
  const planned = ballPosition(intended.finalLayout, "cue")
  return planned ? landingArea(planned, stops) : []
}

function potSuggestion(layout: Layout, targets: readonly ObjectBallId[], { pot, plan }: PotWithPlan): Suggestion {
  const { option, strike, aimAngle, simulation } = pot
  const target = targets[0] as ObjectBallId
  return {
    kind: "pot",
    layout,
    target,
    pocket: option.pocket,
    strike,
    aimAngle,
    ghost: contactPoint(simulation, option.ghost),
    simulation,
    landing: landingFor(layout, strike, aimAngle, simulation),
    railsBeforeContact: 0,
    reason: explainPot(pot, target, targets[1] ?? null),
    plan,
    planNote: explainPlan(targets, plan.length),
  }
}

function hitSuggestion(layout: Layout, target: ObjectBallId, kind: "kick" | "hit", hit: HitCandidate): Suggestion {
  const { strike, aimAngle, simulation, rails } = hit
  const dropped = simulation.pocketed.find((p) => p.ball === target)?.pocket ?? null
  return {
    kind,
    layout,
    target,
    pocket: dropped,
    strike,
    aimAngle,
    ghost: contactPoint(simulation, { x: 0, y: 0 }),
    simulation,
    landing: landingFor(layout, strike, aimAngle, simulation),
    railsBeforeContact: rails,
    reason: kind === "kick" ? explainKick(hit, target) : explainHit(target, wasPocketed(simulation, target)),
    plan: [],
    planNote: null,
  }
}
