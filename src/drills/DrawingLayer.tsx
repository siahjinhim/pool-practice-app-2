import { useContext } from "react"
import { BallShape } from "../table/BallShape"
import type { Point } from "../table/geometry"
import { CUE_LINE, MM, OBJECT_LINE, OrientationContext, pathData, sx, sy, uprightAngle } from "../table/svg"
import type { Drawing, DrillLine, TableNote } from "./model"

/** A smooth route that passes the ends and rounds off each bend. */
function curvedPath(points: readonly Point[]): string {
  const [first, ...rest] = points
  const last = rest.at(-1)
  if (!first || !last || points.length < 3) return pathData(points)
  const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
  const bends = rest.slice(0, -1).map((bend, i, all) => {
    const next = all[i + 1]
    const end = next ? middle(bend, next) : last
    return `Q${sx(bend)} ${sy(bend)} ${sx(end)} ${sy(end)}`
  })
  return `M${sx(first)} ${sy(first)} ${bends.join(" ")}`
}

function Arrow({ points, colour }: { points: readonly Point[]; colour: string }) {
  const end = points.at(-1)
  const before = points.at(-2)
  if (!end || !before) return null
  const angle = (Math.atan2(sy(end) - sy(before), sx(end) - sx(before)) * 180) / Math.PI
  return <path d="M-30 -15 L0 0 L-30 15" transform={`translate(${sx(end)} ${sy(end)}) rotate(${angle})`} fill="none" stroke={colour} strokeWidth={8} />
}

export function LineShape({ line }: { line: Pick<DrillLine, "ball" | "style" | "points" | "curved"> }) {
  const colour = line.ball === "cue" ? CUE_LINE : OBJECT_LINE
  const d = line.curved ? curvedPath(line.points) : pathData(line.points)
  return (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} stroke="#0c3138" strokeOpacity={0.5} strokeWidth={13} />
      <path d={d} stroke={colour} strokeWidth={8} strokeDasharray={line.style === "dotted" ? "0.1 21" : undefined} />
      <Arrow points={line.points} colour={colour} />
    </g>
  )
}

function wrap(text: string, width: number): string[] {
  const lines = [""]
  for (const word of text.split(/\s+/)) {
    const current = lines.at(-1) ?? ""
    if (current !== "" && current.length + word.length + 1 > width) lines.push(word)
    else lines[lines.length - 1] = current === "" ? word : `${current} ${word}`
  }
  return lines
}

function NoteShape({ note }: { note: TableNote }) {
  const angle = uprightAngle(useContext(OrientationContext))
  const lines = wrap(note.text, 22)
  const width = Math.max(...lines.map((l) => l.length)) * 23 + 36
  const height = lines.length * 46 + 22
  return (
    <g transform={`translate(${sx(note.at)} ${sy(note.at)}) rotate(${angle})`}>
      <rect x={-width / 2} y={-height / 2} width={width} height={height} rx={14} fill="#0e1517" fillOpacity={0.82} />
      <text textAnchor="middle" fontSize={40} fontFamily="system-ui, sans-serif" fontWeight={600} fill="#fff8e6">
        {lines.map((line, i) => (
          <tspan key={`${i} ${line}`} x={0} y={-height / 2 + 49 + i * 46}>
            {line}
          </tspan>
        ))}
      </text>
    </g>
  )
}

/** Everything drawn under the balls. */
export function DrawingLayer({ drawing }: { drawing: Drawing }) {
  return (
    <g>
      {drawing.zones.map((z) => (
        <circle
          key={z.id}
          cx={sx(z.centre)}
          cy={sy(z.centre)}
          r={z.radius * MM}
          fill="#9be7b0"
          fillOpacity={0.22}
          stroke="#9be7b0"
          strokeWidth={5}
          strokeDasharray="18 12"
        />
      ))}
      {drawing.lines.map((line) => (
        <LineShape key={line.id} line={line} />
      ))}
    </g>
  )
}

export const NotesLayer = ({ notes }: { notes: readonly TableNote[] }) => (
  <g pointerEvents="none">
    {notes.map((n) => (
      <NoteShape key={n.id} note={n} />
    ))}
  </g>
)

/** A finished drill, with nothing to drag. */
export function DrawingPicture({ drawing }: { drawing: Drawing }) {
  return (
    <>
      <DrawingLayer drawing={drawing} />
      {drawing.layout.balls.map((b) => (
        <BallShape key={b.id} id={b.id} at={b.position} />
      ))}
      <NotesLayer notes={drawing.notes} />
    </>
  )
}
