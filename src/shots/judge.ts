import type { RailId, ShotEvent, Simulation } from "../physics/simulate"
import { BALL_RADIUS, CENTRE_LIMIT_X, CENTRE_LIMIT_Y, distance, type Point } from "../table/geometry"
import type { BallId, Layout } from "../table/layout"

/** Reading what happened in a simulated shot. */

export type BallContact = Extract<ShotEvent, { kind: "ball" }>

export const firstContact = (shot: Simulation): BallContact | undefined =>
  shot.events.find((e): e is BallContact => e.kind === "ball")

export const firstBallHit = (shot: Simulation): BallId | null => firstContact(shot)?.b ?? null

export const wasPocketed = (shot: Simulation, ball: BallId): boolean => shot.pocketed.some((p) => p.ball === ball)

/** Rail bounces by the cue ball, split around its first contact. Repeat bounces in a corner all count. */
export function cueBallRails(shot: Simulation): { before: RailId[]; after: RailId[] } {
  const contact = firstContact(shot)?.t ?? Infinity
  const rails = shot.events.filter((e) => e.kind === "rail" && e.ball === "cue")
  const name = (e: ShotEvent): RailId[] => (e.kind === "rail" ? [e.rail] : [])
  return {
    before: rails.filter((e) => e.t < contact).flatMap(name),
    after: rails.filter((e) => e.t >= contact).flatMap(name),
  }
}

/** Balls other than the cue ball and the target that were moved. */
export function disturbedBalls(shot: Simulation, target: BallId): Set<BallId> {
  const moved = new Set<BallId>()
  for (const e of shot.events) {
    if (e.kind !== "ball") continue
    for (const id of [e.a, e.b]) if (id !== "cue" && id !== target) moved.add(id)
  }
  return moved
}

function railsTouchedAtStart(p: Point): RailId[] {
  const touching = 0.0005
  const rails: RailId[] = []
  if (p.y > CENTRE_LIMIT_Y - touching) rails.push("top")
  if (p.y < -CENTRE_LIMIT_Y + touching) rails.push("bottom")
  if (p.x > CENTRE_LIMIT_X - touching) rails.push("right")
  if (p.x < -CENTRE_LIMIT_X + touching) rails.push("left")
  return rails
}

/**
 * A direct pot: the target drops without using a rail, a jaw or another ball.
 * A ball running along the rail it started beside may brush that rail.
 */
export function isCleanPot(shot: Simulation, start: Point, target: BallId): boolean {
  if (!wasPocketed(shot, target)) return false
  const beside = (at: Point): boolean =>
    (CENTRE_LIMIT_Y - Math.abs(start.y) < BALL_RADIUS / 2 && Math.abs(at.y) > CENTRE_LIMIT_Y - 0.001) ||
    (CENTRE_LIMIT_X - Math.abs(start.x) < BALL_RADIUS / 2 && Math.abs(at.x) > CENTRE_LIMIT_X - 0.001)
  let hits = 0
  for (const e of shot.events) {
    if (e.kind === "ball" && (e.a === target || e.b === target)) {
      const tap = hits > 0 && e.a === "cue" && distance(e.bAt, start) < BALL_RADIUS
      // Touching or very close balls can tap twice as they part.
      if (hits++ > 0 && !tap) return false
    }
    if (e.kind === "rail" && e.ball === target && !(beside(e.at) && e.speed < 0.15)) return false
    if (e.kind === "jaw" && e.ball === target && !(beside(e.at) && e.speed < 0.15)) return false
    if (e.kind === "pocketed" && e.ball === target) return true
  }
  return false
}

/**
 * A legal hit in 9-ball and 10-ball: the lowest ball first, then something
 * drops or reaches a rail, and the cue ball stays on the table.
 */
export function isLegalHit(shot: Simulation, layout: Layout, target: BallId): boolean {
  if (!shot.reliable || firstBallHit(shot) !== target || wasPocketed(shot, "cue")) return false
  const contact = firstContact(shot)?.t ?? Infinity
  if (shot.pocketed.length > 0) return true
  // Pushing a ball into a rail it already touches does not count.
  return shot.events.some((e) => {
    if (e.kind !== "rail" || e.t <= contact) return false
    const start = layout.balls.find((b) => b.id === e.ball)?.position
    return e.ball === "cue" || (start !== undefined && !railsTouchedAtStart(start).includes(e.rail))
  })
}
