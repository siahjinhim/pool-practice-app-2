import { simulate, type Simulation } from "../physics/simulate"
import { BALL_RADIUS, distance, type Point } from "../table/geometry"
import { ballPosition, type Layout, type ObjectBallId } from "../table/layout"
import type { CueStrike } from "../table/strike"
import { withHumanErrors } from "./errors"
import { cueBallRails, firstBallHit, isLegalHit, wasPocketed } from "./judge"
import { angleBetween, directionTo } from "./pots"
import { powerCost, WEIGHTS } from "./weights"

export type HitCandidate = {
  strike: CueStrike
  aimAngle: number
  simulation: Simulation
  rails: number
  /** Share of replays with small errors that are still legal. */
  reliability: number
  cost: number
}

const TURN = 2 * Math.PI
const STEP = TURN / 720

/** The first ball met by a cue ball sent straight in this direction, before any rail. */
function firstBallAlong(layout: Layout, cue: Point, angle: number): ObjectBallId | null {
  const ux = Math.cos(angle)
  const uy = Math.sin(angle)
  let nearest: ObjectBallId | null = null
  let nearestAt = Infinity
  for (const { id, position } of layout.balls) {
    if (id === "cue") continue
    const dx = position.x - cue.x
    const dy = position.y - cue.y
    const along = dx * ux + dy * uy
    const aside = Math.abs(dx * uy - dy * ux)
    if (along <= 1e-9 || aside >= 2 * BALL_RADIUS) continue
    const at = along - Math.sqrt(4 * BALL_RADIUS * BALL_RADIUS - aside * aside)
    if (at < nearestAt) {
      nearestAt = at
      nearest = id
    }
  }
  return nearest
}

/** Directions that reach the target without touching a rail or another ball first. */
export function directAims(layout: Layout, target: ObjectBallId): number[] {
  const cue = ballPosition(layout, "cue")
  const object = ballPosition(layout, target)
  if (!cue || !object) return []
  const middle = directionTo(cue, object)
  const halfWidth = Math.asin(Math.min(1, (2 * BALL_RADIUS) / distance(cue, object)))
  const steps = 60
  return Array.from({ length: 2 * steps - 1 }, (_, i) => middle + (halfWidth * (i + 1 - steps)) / steps).filter(
    (angle) => firstBallAlong(layout, cue, angle) === target,
  )
}

function replayCost(layout: Layout, target: ObjectBallId, strike: CueStrike, aimAngle: number) {
  const tries = withHumanErrors(strike, aimAngle, 8).map((t) =>
    simulate(layout, t.strike, t.aimAngle, { recordPaths: false }),
  )
  const legal = tries.filter((s) => isLegalHit(s, layout, target)).length / tries.length
  const scratch = tries.filter((s) => wasPocketed(s, "cue")).length / tries.length
  return { reliability: legal, cost: (1 - legal) * WEIGHTS.kick.missedHit + scratch * WEIGHTS.kick.scratch }
}

const pottedBonus = (shot: Simulation, target: ObjectBallId): number => (wasPocketed(shot, target) ? -0.5 : 0)

/** The simplest legal hit on a ball that can be seen but not potted. */
export function searchDirectHits(layout: Layout, target: ObjectBallId): HitCandidate | null {
  const aims = directAims(layout, target)
  const cue = ballPosition(layout, "cue")
  const object = ballPosition(layout, target)
  if (!cue || !object) return null
  const middle = directionTo(cue, object)
  const halfWidth = Math.asin(Math.min(1, (2 * BALL_RADIUS) / distance(cue, object)))
  const every = Math.max(1, Math.floor(aims.length / 24))
  const found: HitCandidate[] = []
  for (const aimAngle of aims.filter((_, i) => i % every === 0)) {
    for (const power of [3, 4, 5, 6, 7]) {
      const strike: CueStrike = { power, tipsHigh: 0, tipsRight: 0 }
      const simulation = simulate(layout, strike, aimAngle)
      if (!isLegalHit(simulation, layout, target) || cueBallRails(simulation).before.length > 0) continue
      const thinness = Math.abs(angleBetween(middle, aimAngle)) / halfWidth
      const others = simulation.events.filter((e) => e.kind === "ball").length - 1
      const cost = powerCost(power) + 3 * thinness + 0.5 * others + pottedBonus(simulation, target)
      found.push({ strike, aimAngle, simulation, rails: 0, reliability: 0, cost })
    }
  }
  return mostDependable(layout, target, found, 10)
}

function mostDependable(
  layout: Layout,
  target: ObjectBallId,
  found: HitCandidate[],
  replayed: number,
): HitCandidate | null {
  const checked = found
    .sort((a, b) => a.cost - b.cost)
    .slice(0, replayed)
    .map((c) => {
      const replay = replayCost(layout, target, c.strike, c.aimAngle)
      return { ...c, reliability: replay.reliability, cost: c.cost + replay.cost }
    })
    .sort((a, b) => a.cost - b.cost)
  return checked[0] ?? null
}

type Sweep = { rails: number; angles: number[]; route: string }

/** Try every direction and group neighbouring ones that reach the target by the same rails. */
function sweepKicks(layout: Layout, target: ObjectBallId, strike: CueStrike): Sweep[] {
  const groups: Sweep[] = []
  let current: Sweep | null = null
  for (let i = 0; i < 720; i++) {
    const aimAngle = i * STEP
    let touches = 0
    // A ball frozen to a rail is met at the same moment as that rail, so one touch more than two may still be a two-rail kick.
    const shot = simulate(layout, strike, aimAngle, {
      recordPaths: false,
      stopWhen: (e) => e.kind !== "rail" || ++touches > 3,
    })
    const { before } = cueBallRails(shot)
    const rails = before.length
    const route = before.join("-")
    const works = firstBallHit(shot) === target && (rails === 1 || rails === 2)
    if (!works) current = null
    else if (current && current.route === route) current.angles.push(aimAngle)
    else {
      current = { rails, angles: [aimAngle], route }
      groups.push(current)
    }
  }
  return groups
}

/** A kick is worth suggesting if it survives small errors at least this often. */
const DEPENDABLE = 0.4

/**
 * The easiest legal kick. One rail is always preferred. Two rails are used
 * only when no dependable one-rail kick exists.
 */
export function searchKicks(layout: Layout, target: ObjectBallId): HitCandidate | null {
  let fallback: HitCandidate | null = null
  const sweeps = [4, 5, 6, 7].flatMap((power) => {
    const strike: CueStrike = { power, tipsHigh: 0, tipsRight: 0 }
    return sweepKicks(layout, target, strike).map((sweep) => ({ strike, sweep }))
  })
  for (const rails of [1, 2]) {
    const found = sweeps
      .filter(({ sweep }) => sweep.rails === rails)
      .flatMap(({ strike, sweep }) =>
        // The middle of the window, and either side of it in case the middle scratches.
        [0.5, 0.3, 0.7].flatMap((f): HitCandidate[] => {
          const aimAngle = sweep.angles[Math.floor((sweep.angles.length - 1) * f)]
          if (aimAngle === undefined) return []
          const simulation = simulate(layout, strike, aimAngle)
          if (!isLegalHit(simulation, layout, target)) return []
          const w = WEIGHTS.kick
          const narrow = Math.max(0, Math.log2(w.easyWindowDegrees / (sweep.angles.length * 0.5)))
          const cost =
            narrow * w.perHalving + powerCost(strike.power) + Math.abs(f - 0.5) * 2 + pottedBonus(simulation, target)
          return [{ strike, aimAngle, simulation, rails, reliability: 0, cost }]
        }),
      )
    const best = mostDependable(layout, target, found, 16)
    if (best && best.reliability >= DEPENDABLE) return best
    if (best && (!fallback || best.reliability > fallback.reliability)) fallback = best
  }
  return fallback
}
