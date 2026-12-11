import { useRef, useState, type PointerEvent } from "react"
import { distance, type Point } from "../table/geometry"
import type { BallId } from "../table/layout"
import { CLOTH_EDGE, SIDE_POCKETS, type Mark, type TableInPhoto } from "./tableInPhoto"

export type Photo = { url: string; picture: Blob; width: number; height: number }
export type Grip = { kind: "corner"; index: number } | { kind: "ball"; ball: BallId }

/** How close to a mark, in screen pixels, a press picks it up instead of making a new one. */
const GRIP_PIXELS = 18
const LENS_PIXELS = 150
const LENS_ZOOM = 3

type Look = { at: Point; pressed: boolean; grip: Grip | null; /** Screen pixels for each photo pixel. */ scale: number }

type Props = {
  photo: Photo
  corners: readonly Point[]
  marks: readonly Mark[]
  /** A tapped spot that has no number yet, or the ball being changed. */
  spot: Point | null
  table: TableInPhoto | null
  /** Called when the press ends. `grip` is the mark that was dragged, or null for a fresh tap. */
  onPlace: (at: Point, grip: Grip | null, moved: boolean) => void
}

const label = (ball: BallId): string => (ball === "cue" ? "C" : String(ball))
const line = (points: readonly Point[]): string => points.map((p) => `${p.x},${p.y}`).join(" ")

/** The photo with its marks, and a lens that shows what is under the finger. */
export function PhotoView({ photo, corners, marks, spot, table, onPlace }: Props) {
  const svg = useRef<SVGSVGElement>(null)
  const [look, setLook] = useState<Look | null>(null)
  const [start, setStart] = useState<Point | null>(null)

  const read = (e: PointerEvent): { at: Point; scale: number } | null => {
    const box = svg.current?.getBoundingClientRect()
    if (!box || box.width === 0) return null
    const scale = box.width / photo.width
    const keep = (v: number, limit: number): number => Math.min(limit, Math.max(0, v))
    return { at: { x: keep((e.clientX - box.left) / scale, photo.width), y: keep((e.clientY - box.top) / scale, photo.height) }, scale }
  }

  const gripAt = (at: Point, scale: number): Grip | null => {
    const near = [
      ...corners.map((c, index) => ({ grip: { kind: "corner", index } as Grip, gap: distance(c, at) })),
      ...marks.map((m) => ({ grip: { kind: "ball", ball: m.ball } as Grip, gap: distance(m.pixel, at) })),
    ]
      .filter((g) => g.gap * scale < GRIP_PIXELS)
      .sort((a, b) => a.gap - b.gap)[0]
    return near?.grip ?? null
  }

  const held = (grip: Grip): Point | null => (look?.pressed && look.grip && sameGrip(look.grip, grip) ? look.at : null)
  const unit = Math.max(photo.width, photo.height) / 100
  const drawing = (
    <>
      <image href={photo.url} width={photo.width} height={photo.height} />
      {table && (
        <g fill="none" stroke="#5cc3de" strokeWidth={unit * 0.25}>
          <polygon points={line(CLOTH_EDGE.map(table.toPhoto))} />
          {SIDE_POCKETS.map((p) => {
            const at = table.toPhoto(p)
            return <circle key={p.y} cx={at.x} cy={at.y} r={unit * 1.2} />
          })}
        </g>
      )}
      {corners.map((c, index) => (
        <Target key={index} at={held({ kind: "corner", index }) ?? c} unit={unit} colour="#5cc3de" text={String(index + 1)} />
      ))}
      {marks.map((m) => (
        <Target key={m.ball} at={held({ kind: "ball", ball: m.ball }) ?? m.pixel} unit={unit} colour="#ffc94d" text={label(m.ball)} />
      ))}
      {spot && <Target at={spot} unit={unit} colour="#ffffff" text="?" />}
    </>
  )

  const span = look ? LENS_PIXELS / LENS_ZOOM / look.scale : 0
  const lensOnRight = look !== null && look.at.x < photo.width / 2

  return (
    <div className="photo-frame">
      <svg
        ref={svg}
        className="photo"
        viewBox={`0 0 ${photo.width} ${photo.height}`}
        role="img"
        aria-label="Your photo. Tap it to mark the table."
        onPointerDown={(e) => {
          const seen = read(e)
          if (!seen || e.button !== 0 || look?.pressed) return
          e.currentTarget.setPointerCapture(e.pointerId)
          setStart(seen.at)
          setLook({ ...seen, pressed: true, grip: gripAt(seen.at, seen.scale) })
        }}
        onPointerMove={(e) => {
          const seen = read(e)
          if (seen) setLook((now) => ({ ...seen, pressed: now?.pressed ?? false, grip: now?.grip ?? null }))
        }}
        onPointerUp={(e) => {
          const seen = read(e)
          if (!seen || !look?.pressed) return
          const moved = start !== null && distance(start, seen.at) * seen.scale > 4
          setLook(e.pointerType === "mouse" ? { ...seen, pressed: false, grip: null } : null)
          onPlace(seen.at, look.grip, moved)
        }}
        onPointerCancel={() => setLook(null)}
        onPointerLeave={() => !look?.pressed && setLook(null)}
      >
        {drawing}
      </svg>
      {look && (
        <svg
          className={lensOnRight ? "lens lens-right" : "lens"}
          aria-hidden="true"
          width={LENS_PIXELS}
          height={LENS_PIXELS}
          viewBox={`${look.at.x - span / 2} ${look.at.y - span / 2} ${span} ${span}`}
        >
          {drawing}
          <path
            d={`M${look.at.x - span / 2} ${look.at.y}h${span}M${look.at.x} ${look.at.y - span / 2}v${span}`}
            stroke="#ff4d4d"
            strokeWidth={span / 150}
          />
        </svg>
      )}
    </div>
  )
}

const sameGrip = (a: Grip, b: Grip): boolean =>
  a.kind === "corner" ? b.kind === "corner" && a.index === b.index : b.kind === "ball" && a.ball === b.ball

/** A ring round the exact spot, with its label beside it so that the spot stays visible. */
function Target({ at, unit, colour, text }: { at: Point; unit: number; colour: string; text: string }) {
  return (
    <g transform={`translate(${at.x} ${at.y})`} data-mark={text}>
      <circle r={unit * 0.9} fill="none" stroke="#000" strokeWidth={unit * 0.5} opacity={0.6} />
      <circle r={unit * 0.9} fill="none" stroke={colour} strokeWidth={unit * 0.28} />
      <circle r={unit * 0.18} fill={colour} />
      <text
        x={unit * 1.3}
        y={-unit * 0.9}
        fontSize={unit * 2.6}
        fontWeight={700}
        fontFamily="system-ui, sans-serif"
        fill={colour}
        stroke="#000"
        strokeWidth={unit * 0.5}
        paintOrder="stroke"
      >
        {text}
      </text>
    </g>
  )
}
