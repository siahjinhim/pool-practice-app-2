import { HALF_LENGTH, HALF_WIDTH, pocketById, POCKETS, type PocketId, type Point } from "../table/geometry"
import { EMPTY_LAYOUT, placeBall, type BallId, type Layout } from "../table/layout"
import { isClockwiseShape, perspectiveBetween, project, type Four } from "./perspective"

/** Where the photographer stood: behind a short rail or behind a long rail. */
export type Stand = "end" | "side"

export const CORNER_STEPS = ["near left", "far left", "far right", "near right"] as const

/** The pockets the four corner steps land on, for each place to stand. */
const CORNERS: Record<Stand, readonly [PocketId, PocketId, PocketId, PocketId]> = {
  side: ["bottom-left", "top-left", "top-right", "bottom-right"],
  end: ["top-left", "top-right", "bottom-right", "bottom-left"],
}

export type View = { stand: Stand; /** Show the table turned half way round. */ turned: boolean }

/** Two-way conversion between the photo, in pixels, and the table, in metres. */
export type TableInPhoto = { toTable: (pixel: Point) => Point; toPhoto: (place: Point) => Point }

/** Null when the taps cannot be the corners of a table seen from above, in the order asked for. */
export function findTable(taps: Four, view: View): TableInPhoto | null {
  const spread = Math.hypot(taps[0].x - taps[2].x, taps[0].y - taps[2].y)
  if (!isClockwiseShape(taps, spread * spread * 1e-3)) return null
  const turn = view.turned ? -1 : 1
  const [a, b, c, d] = CORNERS[view.stand].map((id) => {
    const { x, y } = pocketById(id).hole.centre
    return { x: turn * x, y: turn * y }
  }) as unknown as [Point, Point, Point, Point]
  const onTable: Four = [a, b, c, d]
  const toTable = perspectiveBetween(taps, onTable)
  const toPhoto = perspectiveBetween(onTable, taps)
  return { toTable: (p) => project(toTable, p), toPhoto: (p) => project(toPhoto, p) }
}

/** The edge of the cloth, for checking the corners by eye. */
export const CLOTH_EDGE: readonly Point[] = [
  { x: -HALF_LENGTH, y: -HALF_WIDTH },
  { x: -HALF_LENGTH, y: HALF_WIDTH },
  { x: HALF_LENGTH, y: HALF_WIDTH },
  { x: HALF_LENGTH, y: -HALF_WIDTH },
]

export const SIDE_POCKETS: readonly Point[] = POCKETS.filter((p) => p.id.endsWith("middle")).map((p) => p.hole.centre)

/** A tap this far outside the cushions is still taken as a ball on the rail. */
const FORGIVEN = 0.08

export const isOnTable = ({ x, y }: Point): boolean =>
  Math.abs(x) < HALF_LENGTH + FORGIVEN && Math.abs(y) < HALF_WIDTH + FORGIVEN

export type Mark = { ball: BallId; pixel: Point }

/** The traced balls, moved to the nearest legal places. */
export function layoutFromMarks(table: TableInPhoto, marks: readonly Mark[]): Layout {
  return marks
    .map((m) => ({ ball: m.ball, at: table.toTable(m.pixel) }))
    .filter((m) => isOnTable(m.at))
    .reduce((layout, m) => placeBall(layout, m.ball, m.at), EMPTY_LAYOUT)
}
