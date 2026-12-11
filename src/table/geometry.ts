/**
 * The one coordinate system used everywhere: metres, origin at the table
 * centre, x along the long side, y along the short side (y points up).
 */
export type Point = { x: number; y: number }

export const BALL_RADIUS = 0.028575
/** Half the playing surface of a 9 ft table, measured between cushion noses. */
export const HALF_LENGTH = 1.27
export const HALF_WIDTH = 0.635
/** The furthest a ball's centre can be from the table centre. */
export const CENTRE_LIMIT_X = HALF_LENGTH - BALL_RADIUS
export const CENTRE_LIMIT_Y = HALF_WIDTH - BALL_RADIUS

export type PocketId = "top-left" | "top-middle" | "top-right" | "bottom-left" | "bottom-middle" | "bottom-right"

export type Circle = { centre: Point; radius: number }

export type PocketShape = {
  id: PocketId
  kind: "corner" | "side"
  /** A ball drops when its centre enters this circle. */
  hole: Circle
  /** The two rounded cushion tips either side of the opening. */
  jaws: readonly [Circle, Circle]
}

/*
 * Pocket proportions come from tailuge/billiards (PocketGeometry), as multiples
 * of the ball radius. The two jaw insets are narrowed slightly so that the
 * openings measure about 4.6 in (corner) and 5.1 in (side), inside the range
 * of common 9 ft pool tables.
 */
const R = BALL_RADIUS
const CORNER = { holeOffset: 0.6 * R, holeRadius: 2.2 * R, jawInset: 3.15 * R, jawRadius: 0.62 * R }
const SIDE = { holeOffset: 2.0 * R, holeRadius: 1.8 * R, jawInset: 2.65 * R, jawRadius: 0.4 * R }

function cornerPocket(id: PocketId, sx: 1 | -1, sy: 1 | -1): PocketShape {
  return {
    id,
    kind: "corner",
    hole: {
      centre: { x: sx * (HALF_LENGTH + CORNER.holeOffset), y: sy * (HALF_WIDTH + CORNER.holeOffset) },
      radius: CORNER.holeRadius,
    },
    jaws: [
      {
        centre: { x: sx * (HALF_LENGTH - CORNER.jawInset), y: sy * (HALF_WIDTH + CORNER.jawRadius) },
        radius: CORNER.jawRadius,
      },
      {
        centre: { x: sx * (HALF_LENGTH + CORNER.jawRadius), y: sy * (HALF_WIDTH - CORNER.jawInset) },
        radius: CORNER.jawRadius,
      },
    ],
  }
}

function sidePocket(id: PocketId, sy: 1 | -1): PocketShape {
  const jaw = (sx: 1 | -1): Circle => ({
    centre: { x: sx * SIDE.jawInset, y: sy * (HALF_WIDTH + SIDE.jawRadius) },
    radius: SIDE.jawRadius,
  })
  return {
    id,
    kind: "side",
    hole: { centre: { x: 0, y: sy * (HALF_WIDTH + SIDE.holeOffset) }, radius: SIDE.holeRadius },
    jaws: [jaw(-1), jaw(1)],
  }
}

export const POCKETS: readonly PocketShape[] = [
  cornerPocket("top-left", -1, 1),
  sidePocket("top-middle", 1),
  cornerPocket("top-right", 1, 1),
  cornerPocket("bottom-left", -1, -1),
  sidePocket("bottom-middle", -1),
  cornerPocket("bottom-right", 1, -1),
]

export function pocketById(id: PocketId): PocketShape {
  const pocket = POCKETS.find((p) => p.id === id)
  if (!pocket) throw new Error(`Unknown pocket ${id}`)
  return pocket
}

/** Cushions stop at the jaws. Beyond these the edge is a pocket opening. */
export const LONG_RAIL_SPAN = { from: SIDE.jawInset, to: HALF_LENGTH - CORNER.jawInset }
export const SHORT_RAIL_SPAN = HALF_WIDTH - CORNER.jawInset

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y)

/** Shortest distance from a point to the segment a-b. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const lengthSq = dx * dx + dy * dy
  const t = lengthSq === 0 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / lengthSq))
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy))
}
