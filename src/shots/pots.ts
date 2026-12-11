import {
  BALL_RADIUS,
  CENTRE_LIMIT_X,
  CENTRE_LIMIT_Y,
  distance,
  distanceToSegment,
  POCKETS,
  type Circle,
  type PocketId,
  type PocketShape,
  type Point,
} from "../table/geometry"
import { ballPosition, type BallId, type Layout } from "../table/layout"
import { WEIGHTS } from "./weights"

/** Balls passing closer than this are treated as blocked. */
const CLEARANCE = 0.001
const degrees = (r: number): number => (r * 180) / Math.PI

export const directionTo = (from: Point, to: Point): number => Math.atan2(to.y - from.y, to.x - from.x)
export const angleBetween = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a))

/** The directions, anticlockwise from `from` to `to`, that send a ball cleanly between the jaws. */
export type PocketWindow = { from: number; to: number }

export function pocketWindow(ball: Point, pocket: PocketShape): PocketWindow | null {
  const middle = directionTo(ball, pocket.hole.centre)
  // Each jaw blocks the directions that would make the ball touch it.
  const edges = pocket.jaws.map((jaw: Circle) => {
    const offset = angleBetween(middle, directionTo(ball, jaw.centre))
    const blocked = Math.asin(Math.min(1, (jaw.radius + BALL_RADIUS) / distance(ball, jaw.centre)))
    return { offset, blocked }
  })
  const [a, b] = edges
  if (!a || !b) return null
  const [right, left] = a.offset < b.offset ? [a, b] : [b, a]
  const from = Math.max(right.offset + right.blocked, -Math.PI / 4)
  const to = Math.min(left.offset - left.blocked, Math.PI / 4)
  return to - from > 1e-6 ? { from: middle + from, to: middle + to } : null
}

/** A direct pot that is geometrically possible. */
export type PotOption = {
  pocket: PocketId
  object: Point
  /** Direction the object ball should travel. */
  direction: number
  /** Where the cue ball's centre must be at contact. */
  ghost: Point
  cutDegrees: number
  /** How far the cue ball's aim can be off, in degrees, before the pot misses. */
  toleranceDegrees: number
  /** Difficulty points for the pot alone. */
  cost: number
}

export const ghostBall = (object: Point, direction: number): Point => ({
  x: object.x - 2 * BALL_RADIUS * Math.cos(direction),
  y: object.y - 2 * BALL_RADIUS * Math.sin(direction),
})

export const insideTable = (p: Point): boolean =>
  Math.abs(p.x) <= CENTRE_LIMIT_X + 1e-9 && Math.abs(p.y) <= CENTRE_LIMIT_Y + 1e-9

/** The middle of the window, or the nearest direction that keeps the cue ball out of the rail at contact. */
function bestDirection(object: Point, window: PocketWindow): number | null {
  const middle = (window.from + window.to) / 2
  const half = (window.to - window.from) / 2
  for (let i = 0; i <= 20; i++) {
    for (const side of [1, -1]) {
      const direction = middle + (side * half * i) / 20
      if (insideTable(ghostBall(object, direction))) return direction
    }
  }
  return null
}

export function isPathClear(from: Point, to: Point, others: readonly Point[]): boolean {
  return others.every((o) => distanceToSegment(o, from, to) >= 2 * BALL_RADIUS + CLEARANCE)
}

export function potCost(toleranceDegrees: number, cutDegrees: number): number {
  const w = WEIGHTS.pot
  const halvings = Math.max(0, Math.log2(w.easyToleranceDegrees / toleranceDegrees))
  const thin = Math.max(0, cutDegrees - w.thinCutDegrees) / 10
  return halvings * w.perHalving + thin * w.perTenDegreesThinner
}

/** Every pocket the ball could go into directly, easiest first. */
export function potOptions(layout: Layout, target: BallId, cue = ballPosition(layout, "cue")): PotOption[] {
  const object = ballPosition(layout, target)
  if (!cue || !object) return []
  const others = layout.balls.filter((b) => b.id !== "cue" && b.id !== target).map((b) => b.position)
  const options: PotOption[] = []
  for (const pocket of POCKETS) {
    const window = pocketWindow(object, pocket)
    if (!window) continue
    const direction = bestDirection(object, window)
    if (direction === null) continue
    const ghost = ghostBall(object, direction)
    const travel = distance(cue, ghost)
    // Touching balls leave along the line between them, whatever the aim.
    const touching = distance(cue, object) < 2 * BALL_RADIUS + 0.0005
    const aim = touching ? directionTo(cue, object) : directionTo(cue, ghost)
    const cutDegrees = Math.abs(degrees(angleBetween(aim, direction)))
    if (cutDegrees > WEIGHTS.pot.maximumCutDegrees) continue
    const reach = distance(object, pocket.hole.centre)
    const end = { x: object.x + reach * Math.cos(direction), y: object.y + reach * Math.sin(direction) }
    if (!isPathClear(object, end, others)) continue
    if (!touching && !isPathClear(cue, ghost, others)) continue
    const half = degrees((window.to - window.from) / 2)
    const magnify = Math.max(0.5, travel / (2 * BALL_RADIUS * Math.cos((cutDegrees * Math.PI) / 180)))
    const toleranceDegrees = half / magnify
    options.push({
      pocket: pocket.id,
      object,
      direction,
      ghost,
      cutDegrees,
      toleranceDegrees,
      cost: potCost(toleranceDegrees, cutDegrees),
    })
  }
  return options.sort((a, b) => a.cost - b.cost)
}
