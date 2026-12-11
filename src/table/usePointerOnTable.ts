import { useCallback, useRef } from "react"
import type { Point } from "./geometry"
import { MM } from "./svg"

/** How far above a finger the ball is held, in screen pixels, so that it stays visible. */
const FINGER_LIFT = 56

/**
 * Turns a pointer position on screen into a table position, whichever way the
 * table is drawn. Touch positions are lifted above the finger.
 */
export function usePointerOnTable() {
  const surface = useRef<SVGGElement>(null)
  const toTable = useCallback(
    (e: { clientX: number; clientY: number; pointerType?: string }, lift = true): Point | null => {
      const matrix = surface.current?.getScreenCTM()
      if (!matrix) return null
      const y = e.clientY - (lift && e.pointerType === "touch" ? FINGER_LIFT : 0)
      const p = new DOMPoint(e.clientX, y).matrixTransform(matrix.inverse())
      return { x: p.x / MM, y: -p.y / MM }
    },
    [],
  )
  return { surface, toTable }
}
