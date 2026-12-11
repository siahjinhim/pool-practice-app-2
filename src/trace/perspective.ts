import type { Point } from "../table/geometry"

/** A 3 by 3 matrix, row by row, that maps one flat plane onto another as a camera does. */
export type Perspective = readonly [number, number, number, number, number, number, number, number, number]
export type Four = readonly [Point, Point, Point, Point]

/** Swaps the direction of a mapping. The overall scale of the matrix does not matter. */
function inverse([a, b, c, d, e, f, g, h, i]: Perspective): Perspective {
  return [e * i - f * h, c * h - b * i, b * f - c * e, f * g - d * i, a * i - c * g, c * d - a * f, d * h - e * g, b * g - a * h, a * e - b * d]
}

function multiply([a, b, c, d, e, f, g, h, i]: Perspective, [j, k, l, m, n, o, p, q, r]: Perspective): Perspective {
  return [
    a * j + b * m + c * p,
    a * k + b * n + c * q,
    a * l + b * o + c * r,
    d * j + e * m + f * p,
    d * k + e * n + f * q,
    d * l + e * o + f * r,
    g * j + h * m + i * p,
    g * k + h * n + i * q,
    g * l + h * o + i * r,
  ]
}

/** The mapping that sends three axis points and (1,1,1) to the four corners. */
function fromUnitCorners([p, q, r, s]: Four): Perspective {
  const basis: Perspective = [p.x, q.x, r.x, p.y, q.y, r.y, 1, 1, 1]
  const [a, b, c, d, e, f, g, h, i] = inverse(basis)
  const u = a * s.x + b * s.y + c
  const v = d * s.x + e * s.y + f
  const w = g * s.x + h * s.y + i
  return [p.x * u, q.x * v, r.x * w, p.y * u, q.y * v, r.y * w, u, v, w]
}

/** The one perspective mapping that takes each `from` corner to its `to` corner. */
export const perspectiveBetween = (from: Four, to: Four): Perspective =>
  multiply(fromUnitCorners(to), inverse(fromUnitCorners(from)))

export function project([a, b, c, d, e, f, g, h, i]: Perspective, { x, y }: Point): Point {
  const depth = g * x + h * y + i
  return { x: (a * x + b * y + c) / depth, y: (d * x + e * y + f) / depth }
}

/** True when the corners go clockwise round a real four-sided shape, with y pointing down as in a picture. */
export function isClockwiseShape(corners: readonly Point[], smallestTurn: number): boolean {
  return corners.every((p, i) => {
    const q = corners[(i + 1) % corners.length] ?? p
    const r = corners[(i + 2) % corners.length] ?? p
    return (q.x - p.x) * (r.y - q.y) - (q.y - p.y) * (r.x - q.x) > smallestTurn
  })
}
