import { BALL_RADIUS, CENTRE_LIMIT_X, CENTRE_LIMIT_Y } from "../../src/table/geometry"
import { BALL_IDS, isLegalPosition, type Layout } from "../../src/table/layout"

/** A random table with some balls frozen to rails or each other. */
export function randomTable(random: (a: number, b: number) => number): Layout {
  const balls: Layout["balls"] = []
  const count = Math.floor(random(2, 11.99))
  for (const id of BALL_IDS.slice(0, count)) {
    for (let tries = 0; tries < 200; tries++) {
      const last = balls.at(-1)?.position
      const a = random(0, 2 * Math.PI)
      const frozen = last && random(0, 1) < 0.25
      const position = frozen
        ? { x: last.x + Math.cos(a) * 2 * BALL_RADIUS, y: last.y + Math.sin(a) * 2 * BALL_RADIUS }
        : { x: random(-1, 1) * CENTRE_LIMIT_X, y: random(0, 1) < 0.15 ? CENTRE_LIMIT_Y : random(-1, 1) * CENTRE_LIMIT_Y }
      if (isLegalPosition(position, balls.map((b) => b.position))) {
        balls.push({ id, position })
        break
      }
    }
  }
  return { balls }
}
