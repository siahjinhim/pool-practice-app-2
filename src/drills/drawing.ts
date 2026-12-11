import { BALL_RADIUS, distance, distanceToSegment, type Point } from "../table/geometry"
import type { Layout } from "../table/layout"
import { newId } from "../table/newId"
import type { Drawing, DrillLine, TableNote, Zone } from "./model"

/** Pure helpers for editing what is drawn on a drill. */

/** A line that starts on a ball starts at its centre. */
export function snapToBall(p: Point, layout: Layout): Point {
  const ball = layout.balls.find((b) => distance(b.position, p) < 1.6 * BALL_RADIUS)
  return ball ? ball.position : p
}

export type Selection = { kind: "line" | "zone" | "note"; id: string }

/** What a tap at this point picks, with small things winning over big ones. */
export function pick(drawing: Drawing, at: Point, reach: number): Selection | null {
  const note = drawing.notes.find((n) => distance(n.at, at) < Math.max(reach, 0.06))
  if (note) return { kind: "note", id: note.id }
  const nearest = drawing.lines
    .map((l) => ({ id: l.id, gap: distanceToLine(l, at) }))
    .sort((a, b) => a.gap - b.gap)[0]
  if (nearest && nearest.gap < reach) return { kind: "line", id: nearest.id }
  const zone = drawing.zones.find((z) => distance(z.centre, at) < z.radius)
  return zone ? { kind: "zone", id: zone.id } : null
}

function distanceToLine(line: DrillLine, at: Point): number {
  return Math.min(...line.points.slice(1).map((p, i) => distanceToSegment(at, line.points[i] ?? p, p)))
}

/** A spot that can be dragged: a line's point, a new bend in the middle of a segment, or a zone's edge. */
export type Handle =
  | { kind: "point"; index: number; at: Point }
  | { kind: "bend"; after: number; at: Point }
  | { kind: "centre"; at: Point }
  | { kind: "edge"; at: Point }

export function handles(drawing: Drawing, selection: Selection | null): Handle[] {
  if (selection?.kind === "line") {
    const points = drawing.lines.find((l) => l.id === selection.id)?.points ?? []
    return [
      ...points.map((at, index): Handle => ({ kind: "point", index, at })),
      ...points.slice(1).map((b, i): Handle => {
        const a = points[i] ?? b
        return { kind: "bend", after: i, at: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } }
      }),
    ]
  }
  if (selection?.kind === "zone") {
    const zone = drawing.zones.find((z) => z.id === selection.id)
    if (!zone) return []
    const { centre, radius } = zone
    return [
      { kind: "edge", at: { x: centre.x + radius, y: centre.y } },
      { kind: "centre", at: centre },
    ]
  }
  const note = drawing.notes.find((n) => n.id === selection?.id)
  return note ? [{ kind: "centre", at: note.at }] : []
}

export function dragHandle(drawing: Drawing, selection: Selection, handle: Handle, to: Point): Drawing {
  switch (selection.kind) {
    case "line":
      return changeLine(drawing, selection.id, (line) => {
        const points = [...line.points]
        if (handle.kind === "point") points[handle.index] = to
        if (handle.kind === "bend") points.splice(handle.after + 1, 0, to)
        return { ...line, points }
      })
    case "zone":
      return changeZone(drawing, selection.id, (zone) =>
        handle.kind === "edge"
          ? { ...zone, radius: Math.min(0.6, Math.max(0.03, distance(zone.centre, to))) }
          : { ...zone, centre: to },
      )
    case "note":
      return changeNote(drawing, selection.id, (note) => ({ ...note, at: to }))
  }
}

export const changeLine = (d: Drawing, id: string, change: (line: DrillLine) => DrillLine): Drawing => ({
  ...d,
  lines: d.lines.map((l) => (l.id === id ? change(l) : l)),
})
export const changeZone = (d: Drawing, id: string, change: (zone: Zone) => Zone): Drawing => ({
  ...d,
  zones: d.zones.map((z) => (z.id === id ? change(z) : z)),
})
export const changeNote = (d: Drawing, id: string, change: (note: TableNote) => TableNote): Drawing => ({
  ...d,
  notes: d.notes.map((n) => (n.id === id ? change(n) : n)),
})

export const removeSelected = (d: Drawing, { id }: Selection): Drawing => ({
  ...d,
  lines: d.lines.filter((l) => l.id !== id),
  zones: d.zones.filter((z) => z.id !== id),
  notes: d.notes.filter((n) => n.id !== id),
})

export function addLine(d: Drawing, ball: DrillLine["ball"], points: Point[]): { drawing: Drawing; added: Selection } {
  const line: DrillLine = { id: newId(), ball, style: ball === "cue" ? "dotted" : "solid", points, curved: false }
  return { drawing: { ...d, lines: [...d.lines, line] }, added: { kind: "line", id: line.id } }
}

export function addZone(d: Drawing, centre: Point): { drawing: Drawing; added: Selection } {
  const zone: Zone = { id: newId(), centre, radius: 0.13 }
  return { drawing: { ...d, zones: [...d.zones, zone] }, added: { kind: "zone", id: zone.id } }
}

export function addNote(d: Drawing, at: Point): { drawing: Drawing; added: Selection } {
  const note: TableNote = { id: newId(), at, text: "Note" }
  return { drawing: { ...d, notes: [...d.notes, note] }, added: { kind: "note", id: note.id } }
}
