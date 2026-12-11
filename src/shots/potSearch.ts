import { simulate, type Simulation } from "../physics/simulate"
import { BALL_RADIUS, CENTRE_LIMIT_X, CENTRE_LIMIT_Y, distance, POCKETS, type Point } from "../table/geometry"
import { ballPosition, type Layout, type ObjectBallId } from "../table/layout"
import { MAX_TIPS, type CueStrike } from "../table/strike"
import { withHumanErrors } from "./errors"
import { cueBallRails, disturbedBalls, firstBallHit, isCleanPot, wasPocketed } from "./judge"
import { angleBetween, directionTo, ghostBall, insideTable, potOptions, type PotOption } from "./pots"
import { powerCost, WEIGHTS } from "./weights"

export type PotCandidate = {
  option: PotOption
  strike: CueStrike
  aimAngle: number
  simulation: Simulation
  cost: number
}

/** The balls that matter for choosing this shot. */
export type Run = { target: ObjectBallId; next: ObjectBallId | null; after: ObjectBallId | null }

export type SearchGrid = { pockets: number; strikes: readonly CueStrike[] }

function strikes(powers: number[], highs: number[], rights: number[]): CueStrike[] {
  return powers.flatMap((power) =>
    highs.flatMap((tipsHigh) =>
      rights
        .filter((tipsRight) => Math.hypot(tipsRight, tipsHigh) <= MAX_TIPS)
        .map((tipsRight) => ({ power, tipsHigh, tipsRight })),
    ),
  )
}

export const FULL_GRID: SearchGrid = { pockets: 4, strikes: strikes([2, 3, 4, 5, 6, 7, 8], [0, -0.5, 0.5, -1, 1, -2, 2, -3, 3], [0, -0.5, 0.5, -1, 1, -2, 2]) }
export const QUICK_GRID: SearchGrid = { pockets: 2, strikes: strikes([3, 4, 5, 6], [-2, 0, 2], [0]) }

const cueBallTravel = (shot: Simulation): number => {
  const path = shot.paths.cue ?? []
  return path.reduce((sum, p, i) => sum + distance(p, path[i - 1] ?? p), 0)
}

/** Find the aim that sends the object ball the right way once throw and spin are included. */
function solveAim(layout: Layout, target: ObjectBallId, option: PotOption, strike: CueStrike): number | null {
  const cue = ballPosition(layout, "cue")
  if (!cue) return null
  const pair: Layout = { balls: layout.balls.filter((b) => b.id === "cue" || b.id === target) }
  const error = (aim: number): number | null => {
    const hit = simulate(pair, strike, aim, { recordPaths: false, stopWhen: (e) => e.kind === "ball" }).events[0]
    return hit?.kind === "ball"
      ? angleBetween(option.direction, Math.atan2(hit.bVelocity.y, hit.bVelocity.x))
      : null
  }

  const between = directionTo(cue, option.object)
  if (distance(cue, option.object) < 2 * BALL_RADIUS + 0.0005) {
    const tries = [0, 10, -10, 20, -20, 30, -30, 45, -45].map((d) => between + (d * Math.PI) / 180)
    const sizes = tries.map((aim) => Math.abs(error(aim) ?? Infinity))
    return tries[sizes.indexOf(Math.min(...sizes))] ?? null
  }

  let contactDirection = option.direction
  let aim = directionTo(cue, option.ghost)
  for (let i = 0; i < 4; i++) {
    const e = error(aim)
    if (e === null) return null
    if (Math.abs(e) < 1e-4) break
    contactDirection -= e
    const ghost = ghostBall(option.object, contactDirection)
    // Beside a rail there may be no room to allow for all of the throw.
    if (!insideTable(ghost)) break
    aim = directionTo(cue, ghost)
  }
  return aim
}

/** Only a pocket's opening lets a ball go past the cushion line. */
function isInPocketMouth(ball: Point): boolean {
  const pastCushion = Math.abs(ball.x) > CENTRE_LIMIT_X + 0.001 || Math.abs(ball.y) > CENTRE_LIMIT_Y + 0.001
  return pastCushion || POCKETS.some((p) => distance(p.hole.centre, ball) < p.hole.radius + 1.5 * BALL_RADIUS)
}

/** Difficulty points for what the cue ball leaves. Null when moving other balls has spoiled a pot that was there. */
function positionCost(before: Layout, shot: Simulation, run: Run, disturbed: boolean): number | null {
  const w = WEIGHTS.position
  const stop = ballPosition(shot.finalLayout, "cue")
  if (!stop) return w.noNextPot
  const inJaws = isInPocketMouth(stop)
  if (run.next === null) return inJaws ? w.cueBallInJaws : 0
  const best = potOptions(shot.finalLayout, run.next)[0]
  if (!best) {
    if (disturbed && potOptions(withCueAt(before, stop, run.target), run.next).length > 0) return null
    return w.noNextPot
  }
  const railGap = Math.min(CENTRE_LIMIT_X - Math.abs(stop.x), CENTRE_LIMIT_Y - Math.abs(stop.y))
  const crowded = inJaws ? w.cueBallInJaws : railGap < BALL_RADIUS ? w.cueBallNearRail : 0
  const straight = run.after !== null && best.cutDegrees < 4 ? w.nextShotTooStraight : 0
  return Math.min(w.noNextPot, best.cost * w.nextPot + crowded + straight)
}

function withCueAt(layout: Layout, cue: Point, without: ObjectBallId): Layout {
  const rest = layout.balls.filter((b) => b.id !== "cue" && b.id !== without)
  return { balls: [...rest, { id: "cue", position: cue }] }
}

function strikeCost(strike: CueStrike, travelBefore: number): number {
  const w = WEIGHTS.spin
  const low = Math.max(0, -strike.tipsHigh)
  return (
    powerCost(strike.power) +
    Math.abs(strike.tipsRight) * w.perTipOfSide +
    strike.tipsRight ** 2 * w.perTipOfSideSquared +
    Math.max(0, strike.tipsHigh) * w.perTipHigh +
    low * (w.perTipLow + w.perTipLowPerMetre * travelBefore) +
    (Math.hypot(strike.tipsRight, strike.tipsHigh) > MAX_TIPS - 0.1 ? w.atTheLimit : 0)
  )
}

/** The hard rules a suggested pot must pass. */
function isPlayable(shot: Simulation, run: Run, option: PotOption): boolean {
  return (
    shot.reliable &&
    firstBallHit(shot) === run.target &&
    !wasPocketed(shot, "cue") &&
    shot.pocketed.length === 1 &&
    shot.pocketed[0]?.pocket === option.pocket &&
    isCleanPot(shot, option.object, run.target)
  )
}

/** All pots that work, cheapest first. */
export function searchPots(layout: Layout, run: Run, grid: SearchGrid): PotCandidate[] {
  const cue = ballPosition(layout, "cue")
  if (!cue) return []
  const found: PotCandidate[] = []
  for (const option of potOptions(layout, run.target).slice(0, grid.pockets)) {
    for (const strike of grid.strikes) {
      const aimAngle = solveAim(layout, run.target, option, strike)
      if (aimAngle === null) continue
      const simulation = simulate(layout, strike, aimAngle)
      if (!isPlayable(simulation, run, option)) continue
      const disturbed = disturbedBalls(simulation, run.target)
      const position = positionCost(layout, simulation, run, disturbed.size > 0)
      if (position === null) continue
      const w = WEIGHTS.cueBall
      const cost =
        option.cost +
        position +
        strikeCost(strike, distance(cue, option.ghost)) +
        cueBallRails(simulation).after.length * w.perRail +
        simulation.events.filter((e) => e.kind === "jaw" && e.ball === "cue").length * w.perJawHit +
        cueBallTravel(simulation) * w.perMetreTravelled +
        disturbed.size * w.perBallDisturbed
      found.push({ option, strike, aimAngle, simulation, cost })
    }
  }
  return found.sort((a, b) => a.cost - b.cost)
}

/** Replay a shot with small human errors and add the cost of what goes wrong. */
export function addErrorCost(layout: Layout, run: Run, candidate: PotCandidate, replays: number): PotCandidate {
  let scratches = 0
  let misses = 0
  let lost = 0
  const tries = withHumanErrors(candidate.strike, candidate.aimAngle, replays)
  for (const t of tries) {
    const shot = simulate(layout, t.strike, t.aimAngle, { recordPaths: false })
    if (wasPocketed(shot, "cue")) scratches++
    else if (!wasPocketed(shot, run.target)) misses++
    else {
      const left = positionCost(layout, shot, run, false) ?? WEIGHTS.position.noNextPot
      lost += left / WEIGHTS.position.noNextPot
    }
  }
  const w = WEIGHTS.errors
  const extra = (scratches * w.scratch + misses * w.missedPot + lost * w.lostPosition) / tries.length
  return { ...candidate, cost: candidate.cost + extra }
}
