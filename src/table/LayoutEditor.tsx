import { useEffect, useEffectEvent, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react"
import { ballName } from "./ballStyle"
import { BallShape } from "./BallShape"
import { BallToken } from "./BallToken"
import { BALL_RADIUS, distance, HALF_LENGTH, HALF_WIDTH, type Point } from "./geometry"
import { ballPosition, EMPTY_LAYOUT, placeBall, removeBall, type BallId, type Layout } from "./layout"
import { MM, sx, sy } from "./svg"
import { TableView } from "./TableView"
import { useOrientation } from "./useOrientation"
import { usePointerOnTable } from "./usePointerOnTable"

/** Balls are small on a phone, so a touch this close (in screen pixels) picks one up. */
const GRAB_PIXELS = 30
/** Dragging a ball's centre this far past the rails takes it off the table. */
const OFF_TABLE = 0.1
const TAP_PIXELS = 6

type Drag = { id: BallId; pointerId: number; at: Point | null; start: { x: number; y: number }; moved: boolean }

/** Another tool, such as line drawing, can take over touches on the cloth. */
export type TableTool = {
  onPointerDown: (at: Point, e: PointerEvent<SVGSVGElement>) => void
  onPointerMove?: (at: Point, e: PointerEvent<SVGSVGElement>) => void
  onPointerUp?: (at: Point, e: PointerEvent<SVGSVGElement>) => void
}

type Props = {
  label: string
  layout: Layout
  onChange: (layout: Layout) => void
  /** Balls that may be used, in tray order. */
  balls: readonly BallId[]
  /** Drawn on the cloth, under the balls. */
  children?: ReactNode
  /** Drawn above the balls. */
  above?: ReactNode
  /** When set, the balls stay still and the tool gets the touches. */
  tool?: TableTool | null
  /** Buttons shown beside the tray, such as undo. */
  actions?: ReactNode
}

const isOffTable = (p: Point): boolean =>
  Math.abs(p.x) > HALF_LENGTH + OFF_TABLE || Math.abs(p.y) > HALF_WIDTH + OFF_TABLE

/** Drawings may reach the pockets and the wood, but not leave the picture. */
const onWood = ({ x, y }: Point): Point => ({
  x: Math.min(HALF_LENGTH + OFF_TABLE, Math.max(-HALF_LENGTH - OFF_TABLE, x)),
  y: Math.min(HALF_WIDTH + OFF_TABLE, Math.max(-HALF_WIDTH - OFF_TABLE, y)),
})

/** The shared table with balls that can be dragged on, around and off. */
export function LayoutEditor({ label, layout, onChange, balls, children, above, tool, actions }: Props) {
  const orientation = useOrientation()
  const { surface, toTable } = usePointerOnTable()
  const svg = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [selected, setSelected] = useState<BallId | null>(null)

  const nearestBall = (e: { clientX: number; clientY: number }): BallId | null => {
    const at = toTable(e, false)
    const width = svg.current?.getBoundingClientRect().width
    const units = svg.current?.viewBox.baseVal.width
    if (!at || !width || !units) return null
    const reach = Math.max(BALL_RADIUS, (GRAB_PIXELS * units) / width / MM)
    const near = layout.balls
      .map((b) => ({ id: b.id, gap: distance(b.position, at) }))
      .filter((b) => b.gap < reach)
      .sort((a, b) => a.gap - b.gap)[0]
    return near?.id ?? null
  }

  // Stop the page from scrolling only when a finger lands on a ball or a drawing tool is in use.
  const holdsTouch = useEffectEvent((e: TouchEvent) => {
    const touch = e.touches[0]
    if (touch && e.cancelable && (tool || selected !== null || nearestBall(touch) !== null)) e.preventDefault()
  })
  useEffect(() => {
    const element = svg.current
    const listener = (e: TouchEvent): void => holdsTouch(e)
    element?.addEventListener("touchstart", listener, { passive: false })
    return () => element?.removeEventListener("touchstart", listener)
  }, [])

  const startDrag = (id: BallId, e: PointerEvent): void => {
    if (drag || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ id, pointerId: e.pointerId, at: null, start: { x: e.clientX, y: e.clientY }, moved: false })
  }

  const moveDrag = (e: PointerEvent): void => {
    if (drag?.pointerId !== e.pointerId) return
    const moved = drag.moved || Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) > TAP_PIXELS
    if (moved) setDrag({ ...drag, moved, at: toTable(e) })
  }

  const endDrag = (e: PointerEvent): void => {
    if (drag?.pointerId !== e.pointerId) return
    setDrag(null)
    if (!drag.moved) {
      setSelected(selected === drag.id ? null : drag.id)
      return
    }
    const at = toTable(e)
    if (!at) return
    setSelected(null)
    if (!isOffTable(at)) onChange(placeBall(layout, drag.id, at))
    else if (ballPosition(layout, drag.id)) onChange(removeBall(layout, drag.id))
  }

  const pressTable = (e: PointerEvent<SVGSVGElement>): void => {
    if (tool) {
      const at = toTable(e, false)
      if (at && e.button === 0) tool.onPointerDown(onWood(at), e)
      return
    }
    const id = nearestBall(e)
    if (id !== null && (selected === null || selected === id || ballPosition(layout, selected))) {
      startDrag(id, e)
      return
    }
    const at = toTable(e, false)
    if (selected !== null && at && !isOffTable(at)) {
      onChange(placeBall(layout, selected, at))
      setSelected(null)
    }
  }

  const pressKey = (e: KeyboardEvent, id: BallId): void => {
    const step = e.shiftKey ? 0.001 : 0.01
    const moves: Record<string, Point> = {
      ArrowLeft: { x: -step, y: 0 },
      ArrowRight: { x: step, y: 0 },
      ArrowUp: { x: 0, y: step },
      ArrowDown: { x: 0, y: -step },
    }
    const at = ballPosition(layout, id)
    const screen = moves[e.key]
    if (at && screen) {
      e.preventDefault()
      const move = orientation === "portrait" ? { x: screen.y, y: -screen.x } : screen
      onChange(placeBall(layout, id, { x: at.x + move.x, y: at.y + move.y }))
    } else if (e.key === "Delete" || e.key === "Backspace") {
      e.preventDefault()
      onChange(removeBall(layout, id))
    }
  }

  const dragging = drag?.moved && drag.at ? { id: drag.id, at: drag.at } : null
  const preview = dragging && !isOffTable(dragging.at) ? placeBall(layout, dragging.id, dragging.at) : layout
  const leaving = dragging !== null && isOffTable(dragging.at)
  const inTray = balls.filter((id) => !ballPosition(layout, id))
  const selectedAt = selected === null ? undefined : ballPosition(preview, selected)

  return (
    <div className="layout-editor" data-orientation={orientation}>
      <div className="table-frame">
        <TableView
          ref={svg}
          label={label}
          orientation={orientation}
          surfaceRef={surface}
          className={tool ? "table table-drawing" : "table"}
          onPointerDown={pressTable}
          onPointerMove={(e) => {
            const at = tool?.onPointerMove && toTable(e, false)
            if (at) tool?.onPointerMove?.(onWood(at), e)
            else moveDrag(e)
          }}
          onPointerUp={(e) => {
            const at = tool?.onPointerUp && toTable(e, false)
            if (at) tool?.onPointerUp?.(onWood(at), e)
            else endDrag(e)
          }}
          onPointerCancel={() => setDrag(null)}
        >
          {children}
          {selectedAt && (
            <circle cx={sx(selectedAt)} cy={sy(selectedAt)} r={48} fill="none" stroke="#ffc94d" strokeWidth={7} />
          )}
          {preview.balls.map((b) => (
            <g
              key={b.id}
              className="ball"
              role="button"
              tabIndex={tool ? -1 : 0}
              aria-label={`${ballName(b.id)}. Arrow keys move it, Delete removes it.`}
              data-ball={b.id}
              opacity={leaving && b.id === dragging.id ? 0.25 : 1}
              onKeyDown={(e) => pressKey(e, b.id)}
            >
              <BallShape id={b.id} at={b.position} />
            </g>
          ))}
          {above}
        </TableView>
      </div>
      {!tool && (
        <div className="tray-bar">
          <div className="tray" role="group" aria-label="Balls to place">
            {inTray.map((id) => (
              <button
                key={id}
                type="button"
                className="tray-ball"
                aria-pressed={selected === id}
                aria-label={`Place the ${ballName(id).toLowerCase()}`}
                onPointerDown={(e) => startDrag(id, e)}
                onPointerMove={moveDrag}
                onPointerUp={endDrag}
                onPointerCancel={() => setDrag(null)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault()
                    onChange(placeBall(layout, id, { x: 0, y: 0 }))
                  }
                }}
              >
                <BallToken id={id} />
              </button>
            ))}
            {inTray.length === 0 && <p className="hint">All the balls are on the table.</p>}
          </div>
          <div className="tray-actions">
            {selected !== null && selectedAt && (
              <button
                type="button"
                onClick={() => {
                  onChange(removeBall(layout, selected))
                  setSelected(null)
                }}
              >
                Remove {ballName(selected).toLowerCase()}
              </button>
            )}
            {actions}
            <button type="button" disabled={layout.balls.length === 0} onClick={() => onChange(EMPTY_LAYOUT)}>
              Clear table
            </button>
          </div>
          <p className="hint">
            {selected !== null && !selectedAt
              ? `Now tap the table where the ${ballName(selected).toLowerCase()} goes.`
              : "Drag balls onto the table, or tap one and then tap the table. Drag a ball past the rail to remove it."}
          </p>
        </div>
      )}
    </div>
  )
}
