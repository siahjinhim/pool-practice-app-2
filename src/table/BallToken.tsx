import { ballStyle } from "./ballStyle"
import { BALL_RADIUS } from "./geometry"
import type { BallId } from "./layout"
import { BallShape } from "./BallShape"
import { MM } from "./svg"

const CENTRE = { x: 0, y: 0 }

/** A ball as a small standalone picture, for trays and lists. */
export function BallToken({ id, size = 40 }: { id: BallId; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-32 -32 64 64" aria-hidden="true" data-colour={ballStyle(id).colour}>
      <BallShape id={id} at={CENTRE} />
      {/* Without this the 8 disappears against the dark page. */}
      <circle r={BALL_RADIUS * MM + 1} fill="none" stroke="#fff" strokeOpacity={0.35} strokeWidth={1.5} />
    </svg>
  )
}
