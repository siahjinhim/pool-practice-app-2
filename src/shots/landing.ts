import { BALL_RADIUS, CENTRE_LIMIT_X, CENTRE_LIMIT_Y, distance, type Point } from "../table/geometry"

/** One try in eight may go further astray than the shaded area shows. */
const TYPICAL_SHARE = 7 / 8

/** The region around the usual stopping points, grown by one ball radius and kept on the table. */
export function landingArea(planned: Point, stops: readonly Point[]): Point[] {
  const usual = [...stops]
    .sort((a, b) => distance(a, planned) - distance(b, planned))
    .slice(0, Math.ceil(stops.length * TYPICAL_SHARE))
  const grown = [planned, ...usual].flatMap((p) =>
    Array.from({ length: 12 }, (_, i) => {
      const a = (i * Math.PI) / 6
      return {
        x: clamp(p.x + BALL_RADIUS * Math.cos(a), CENTRE_LIMIT_X + BALL_RADIUS),
        y: clamp(p.y + BALL_RADIUS * Math.sin(a), CENTRE_LIMIT_Y + BALL_RADIUS),
      }
    }),
  )
  return convexHull(grown)
}

const clamp = (v: number, limit: number): number => Math.min(limit, Math.max(-limit, v))

export function convexHull(points: readonly Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  if (sorted.length < 3) return sorted
  const cross = (o: Point, a: Point, b: Point): number => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const half = (ordered: Point[]): Point[] => {
    const chain: Point[] = []
    for (const p of ordered) {
      for (;;) {
        const b = chain.at(-1)
        const a = chain.at(-2)
        if (!a || !b || cross(a, b, p) > 0) break
        chain.pop()
      }
      chain.push(p)
    }
    return chain.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}
