import type { Ball } from "./ball"
import { R } from "./constants"

/**
 * Hit a ball with a level cue.
 *
 * right and high are contact offsets as fractions of the ball radius, seen by
 * the shooter. See https://billiards.colostate.edu/technical_proofs/new/TP_A-12.pdf
 */
export function cueStrike(ball: Ball, angle: number, speed: number, right: number, high: number): void {
  const v = speed * (1 - 0.25 * (right * right + high * high))
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const spinRate = ((5 / 2) * v) / R
  ball.vel.set(v * cos, v * sin, 0)
  // Follow rolls the ball forwards. Hitting right of centre turns it anticlockwise seen from above.
  ball.rvel.set(-sin * spinRate * high, cos * spinRate * high, spinRate * right)
  ball.state = "sliding"
}
