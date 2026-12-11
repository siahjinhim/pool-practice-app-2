import { describe, expect, it } from "vitest"
import { BALL_RADIUS, distance, pocketById, type PocketId, type Point } from "../../src/table/geometry"
import type { BallId } from "../../src/table/layout"
import { ballPosition, isLegalLayout } from "../../src/table/layout"
import type { Four } from "../../src/trace/perspective"
import { findTable, layoutFromMarks, type Stand, type TableInPhoto } from "../../src/trace/tableInPhoto"
import { PHOTOS, type Camera } from "../support/camera"
import { seeded } from "../support/random"

const BALLS: [BallId, Point][] = [
  ["cue", { x: -0.9, y: 0.3 }],
  [1, { x: 0.02, y: -0.55 }],
  [4, { x: 1.1, y: 0.5 }],
  [9, { x: 0.6, y: -0.1 }],
  [10, { x: -1.15, y: -0.5 }],
]

/** The order the app asks for: near left, far left, far right, near right. */
const SEEN_FROM: Record<Stand, [PocketId, PocketId, PocketId, PocketId]> = {
  end: ["top-left", "top-right", "bottom-right", "bottom-left"],
  side: ["bottom-left", "top-left", "top-right", "bottom-right"],
}

function tapCorners(photo: Camera, stand: Stand, shake = () => 0): Four {
  return SEEN_FROM[stand].map((id) => {
    const { x, y } = pocketById(id).hole.centre
    const at = photo.toPixel(x, y)
    return { x: at.x + shake(), y: at.y + shake() }
  }) as unknown as Four
}

function trace(photo: Camera, table: TableInPhoto, shake = () => 0) {
  return layoutFromMarks(
    table,
    BALLS.map(([ball, { x, y }]) => {
      const at = photo.toPixel(x, y)
      return { ball, pixel: { x: at.x + shake(), y: at.y + shake() } }
    }),
  )
}

const found = (table: TableInPhoto | null): TableInPhoto => {
  if (!table) throw new Error("The table was not found")
  return table
}

describe("tracing a photo", () => {
  it.each([
    ["end", PHOTOS.end],
    ["side", PHOTOS.side],
    ["side", PHOTOS.cornerish],
  ] as const)("puts the balls back where they were, photographed from the %s", (stand, photo) => {
    const layout = trace(photo, found(findTable(tapCorners(photo, stand), { stand, turned: false })))
    for (const [ball, at] of BALLS) expect(distance(ballPosition(layout, ball) ?? { x: 9, y: 9 }, at)).toBeLessThan(1e-6)
  })

  it.each([
    ["end", PHOTOS.end],
    ["side", PHOTOS.side],
  ] as const)("stays close when taps on a photo from the %s are up to 3 pixels off", (stand, photo) => {
    const random = seeded(7)
    const shake = (): number => random(-3, 3)
    const errors = Array.from({ length: 200 }).flatMap(() => {
      const layout = trace(photo, found(findTable(tapCorners(photo, stand, shake), { stand, turned: false })), shake)
      return BALLS.map(([ball, at]) => distance(ballPosition(layout, ball) ?? { x: 9, y: 9 }, at))
    })
    errors.sort((x, y) => x - y)
    expect(errors[Math.floor(errors.length / 2)]).toBeLessThan(BALL_RADIUS)
    expect(errors[Math.floor(errors.length * 0.9)]).toBeLessThan(2 * BALL_RADIUS)
  })

  it("turns the whole table half way round", () => {
    const layout = trace(PHOTOS.side, found(findTable(tapCorners(PHOTOS.side, "side"), { stand: "side", turned: true })))
    for (const [ball, at] of BALLS) {
      expect(distance(ballPosition(layout, ball) ?? { x: 9, y: 9 }, { x: -at.x, y: -at.y })).toBeLessThan(1e-6)
    }
  })

  it("shows where a table position is in the photo", () => {
    const { toPhoto, toTable } = found(findTable(tapCorners(PHOTOS.end, "end"), { stand: "end", turned: false }))
    const seen = toPhoto({ x: 0.4, y: -0.2 })
    expect(distance(seen, PHOTOS.end.toPixel(0.4, -0.2))).toBeLessThan(1e-6)
    expect(distance(toTable(seen), { x: 0.4, y: -0.2 })).toBeLessThan(1e-9)
  })

  it("keeps touching balls legal", () => {
    const table = found(findTable(tapCorners(PHOTOS.side, "side"), { stand: "side", turned: false }))
    const layout = layoutFromMarks(table, [
      { ball: 1, pixel: PHOTOS.side.toPixel(0.2, 0.1) },
      { ball: 2, pixel: PHOTOS.side.toPixel(0.23, 0.11) },
      { ball: 3, pixel: PHOTOS.side.toPixel(1.3, 0.1) },
    ])
    expect(layout.balls).toHaveLength(3)
    expect(isLegalLayout(layout)).toBe(true)
  })

  it("ignores a tap that is not on the table", () => {
    const table = found(findTable(tapCorners(PHOTOS.side, "side"), { stand: "side", turned: false }))
    expect(layoutFromMarks(table, [{ ball: 1, pixel: { x: 5, y: 5 } }]).balls).toEqual([])
  })

  it("refuses corners that cross over, fold in, line up or go the wrong way round", () => {
    const [a, b, c, d] = tapCorners(PHOTOS.side, "side")
    const view = { stand: "side", turned: false } as const
    expect(findTable([a, c, b, d], view)).toBeNull()
    expect(findTable([d, c, b, a], view)).toBeNull()
    expect(findTable([a, a, c, d], view)).toBeNull()
    expect(findTable([{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 20, y: 20 }, { x: 30, y: 30 }], view)).toBeNull()
    expect(findTable([a, b, { x: (a.x + b.x + d.x) / 3, y: (a.y + b.y + d.y) / 3 }, d], view)).toBeNull()
  })
})
