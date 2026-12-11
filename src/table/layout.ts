import { BALL_RADIUS, CENTRE_LIMIT_X, CENTRE_LIMIT_Y, distance, type Point } from "./geometry"

export const BALL_IDS = ["cue", 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const
export type BallId = (typeof BALL_IDS)[number]
export type ObjectBallId = Exclude<BallId, "cue">

export type PlacedBall = { id: BallId; position: Point }
/** Each ball appears at most once. */
export type Layout = { balls: PlacedBall[] }

export const EMPTY_LAYOUT: Layout = { balls: [] }

/** Balls this close are treated as touching. */
export const TOUCHING = 1e-6
/** A drag that ends this close to a rail or ball settles against it. */
const SNAP = 0.006

export function ballPosition(layout: Layout, id: BallId): Point | undefined {
  return layout.balls.find((b) => b.id === id)?.position
}

export function objectBalls(layout: Layout): { id: ObjectBallId; position: Point }[] {
  return layout.balls
    .flatMap(({ id, position }) => (id === "cue" ? [] : [{ id, position }]))
    .sort((a, b) => a.id - b.id)
}

export function removeBall(layout: Layout, id: BallId): Layout {
  return { balls: layout.balls.filter((b) => b.id !== id) }
}

export function isLegalPosition(position: Point, others: readonly Point[]): boolean {
  return (
    Number.isFinite(position.x) &&
    Number.isFinite(position.y) &&
    Math.abs(position.x) <= CENTRE_LIMIT_X + TOUCHING &&
    Math.abs(position.y) <= CENTRE_LIMIT_Y + TOUCHING &&
    others.every((o) => distance(o, position) >= 2 * BALL_RADIUS - TOUCHING)
  )
}

export function isLegalLayout(layout: Layout): boolean {
  const ids = new Set(layout.balls.map((b) => b.id))
  return (
    ids.size === layout.balls.length &&
    layout.balls.every((ball) =>
      isLegalPosition(
        ball.position,
        layout.balls.filter((b) => b !== ball).map((b) => b.position),
      ),
    )
  )
}

const clamp = (v: number, limit: number): number => Math.min(limit, Math.max(-limit, v))

function clampToTable(p: Point): Point {
  return { x: clamp(p.x, CENTRE_LIMIT_X), y: clamp(p.y, CENTRE_LIMIT_Y) }
}

/** Positions touching one ball that also touch a rail or a second ball, plus the nearest touching point. */
function touchingPositions(wanted: Point, others: readonly Point[]): Point[] {
  const gap = 2 * BALL_RADIUS * (1 + 1e-9)
  const spots: Point[] = []
  for (const [i, o] of others.entries()) {
    const d = distance(o, wanted)
    const ux = d > 1e-9 ? (wanted.x - o.x) / d : 1
    const uy = d > 1e-9 ? (wanted.y - o.y) / d : 0
    spots.push({ x: o.x + ux * gap, y: o.y + uy * gap })
    for (const x of [-CENTRE_LIMIT_X, CENTRE_LIMIT_X]) {
      const h = gap * gap - (x - o.x) ** 2
      if (h >= 0) spots.push({ x, y: o.y + Math.sqrt(h) }, { x, y: o.y - Math.sqrt(h) })
    }
    for (const y of [-CENTRE_LIMIT_Y, CENTRE_LIMIT_Y]) {
      const h = gap * gap - (y - o.y) ** 2
      if (h >= 0) spots.push({ x: o.x + Math.sqrt(h), y }, { x: o.x - Math.sqrt(h), y })
    }
    for (const p of others.slice(i + 1)) {
      const apart = distance(o, p)
      if (apart > 2 * gap || apart < 1e-9) continue
      const rise = Math.sqrt(gap * gap - (apart / 2) ** 2)
      const mid = { x: (o.x + p.x) / 2, y: (o.y + p.y) / 2 }
      const n = { x: -(p.y - o.y) / apart, y: (p.x - o.x) / apart }
      spots.push({ x: mid.x + n.x * rise, y: mid.y + n.y * rise }, { x: mid.x - n.x * rise, y: mid.y - n.y * rise })
    }
  }
  return spots
}

/**
 * The legal position nearest to where the player wants a ball. Small gaps to a
 * rail or another ball close up, so frozen balls are easy to set.
 */
export function settlePosition(wanted: Point, others: readonly Point[]): Point {
  const onTable = clampToTable(wanted)
  const snapped = {
    x: CENTRE_LIMIT_X - Math.abs(onTable.x) < SNAP ? Math.sign(onTable.x) * CENTRE_LIMIT_X : onTable.x,
    y: CENTRE_LIMIT_Y - Math.abs(onTable.y) < SNAP ? Math.sign(onTable.y) * CENTRE_LIMIT_Y : onTable.y,
  }
  const closest = Math.min(...others.map((o) => distance(o, snapped)))
  if (closest >= 2 * BALL_RADIUS + SNAP / 2) return snapped

  const candidates = touchingPositions(snapped, others)
    .filter((p) => isLegalPosition(p, others))
    .sort((a, b) => distance(a, wanted) - distance(b, wanted))
  return candidates[0] ?? onTable
}

/** Put a ball on the table (or move it), settling it into the nearest legal spot. */
export function placeBall(layout: Layout, id: BallId, wanted: Point): Layout {
  const rest = layout.balls.filter((b) => b.id !== id)
  const position = settlePosition(
    wanted,
    rest.map((b) => b.position),
  )
  return { balls: [...rest, { id, position }] }
}
