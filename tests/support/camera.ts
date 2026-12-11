import type { Point } from "../../src/table/geometry"

type Vector = readonly [number, number, number]

export type Camera = { width: number; height: number; toPixel: (x: number, y: number, z?: number) => Point; scaleAt: (p: Point) => number }

/** An ideal camera. Positions are in metres with z up from the cloth. */
export function camera(from: Vector, lookingAt: Vector, { width = 1600, height = 1200, zoom = 1 } = {}): Camera {
  const minus = (a: Vector, b: Vector): Vector => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
  const dot = (a: Vector, b: Vector): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const cross = (a: Vector, b: Vector): Vector => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const unit = (a: Vector): Vector => {
    const length = Math.sqrt(dot(a, a))
    return [a[0] / length, a[1] / length, a[2] / length]
  }
  const ahead = unit(minus(lookingAt, from))
  const right = unit(cross(ahead, [0, 0, 1]))
  const up = cross(right, ahead)
  const focal = 0.8 * width * zoom
  return {
    width,
    height,
    toPixel(x, y, z = 0) {
      const ray = minus([x, y, z], from)
      const depth = dot(ray, ahead)
      return { x: width / 2 + (focal * dot(ray, right)) / depth, y: height / 2 - (focal * dot(ray, up)) / depth }
    },
    scaleAt: ({ x, y }) => focal / dot(minus([x, y, 0], from), ahead),
  }
}

/** Ordinary phone photos: standing behind a rail, not quite square to the table. */
export const PHOTOS = {
  end: camera([-3.1, 0.25, 1.35], [-0.1, 0, -0.1]),
  side: camera([0.3, -2.7, 1.5], [0, 0, 0], { zoom: 0.8 }),
  cornerish: camera([-2.6, -1.6, 1.5], [0, 0, -0.1], { zoom: 0.9 }),
}
