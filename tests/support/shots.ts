import { distance, type Point } from "../../src/table/geometry"
import type { BallId, Layout } from "../../src/table/layout"
import type { CueStrike } from "../../src/table/strike"
import { simulate, type PathPoint, type ShotEvent, type Simulation } from "../../src/physics/simulate"

export const layout = (balls: Partial<Record<BallId, readonly [number, number]>>): Layout => ({
  balls: Object.entries(balls).map(([id, [x, y]]) => ({
    id: id === "cue" ? "cue" : (Number(id) as BallId),
    position: { x, y },
  })),
})

export const strike = (power: number, tipsHigh = 0, tipsRight = 0): CueStrike => ({ power, tipsHigh, tipsRight })

export const degrees = (radians: number): number => (radians * 180) / Math.PI
export const radians = (deg: number): number => (deg * Math.PI) / 180

/** Signed difference between two directions, in degrees. Positive is anticlockwise (to the left). */
export function turn(from: number, to: number): number {
  return degrees(Math.atan2(Math.sin(to - from), Math.cos(to - from)))
}

export const direction = (a: Point, b: Point): number => Math.atan2(b.y - a.y, b.x - a.x)

export function pathOf(result: Simulation, ball: BallId): PathPoint[] {
  const path = result.paths[ball]
  if (!path) throw new Error(`Ball ${ball} did not move`)
  return path
}

export function firstEvent<K extends ShotEvent["kind"]>(result: Simulation, kind: K): Extract<ShotEvent, { kind: K }> {
  const event = result.events.find((e) => e.kind === kind)
  if (!event) throw new Error(`No ${kind} event`)
  return event as Extract<ShotEvent, { kind: K }>
}

/** Direction a ball travels just after a moment in the shot, measured over a short distance. */
export function directionAfter(path: PathPoint[], from: Point, over = 0.02): number {
  const start = path.findIndex((p) => distance(p, from) < 1e-6)
  const rest = path.slice(start)
  const next = rest.find((p) => distance(p, from) >= over) ?? rest.at(-1)
  if (start < 0 || !next) throw new Error("The path does not pass through that point")
  return direction(from, next)
}

/** Aim so that the cue ball meets the object ball with a given cut. Positive cuts send the object ball left. */
export function aimForCut(cue: Point, object: Point, cutDegrees: number): number {
  const d = distance(cue, object)
  const centre = direction(cue, object)
  // The cut angle is measured at contact, so solve for the aim line's offset from the object ball.
  const offset = 2 * 0.028575 * Math.sin(radians(cutDegrees))
  return centre - Math.asin(offset / d)
}

export const play = (
  balls: Partial<Record<BallId, readonly [number, number]>>,
  s: CueStrike,
  aim: number,
): Simulation => simulate(layout(balls), s, aim)
