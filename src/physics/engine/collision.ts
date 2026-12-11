import type { Ball } from "./ball"
import { BALL_RESTITUTION, I, m, R } from "./constants"
import { Vector3 } from "./vector3"

/** Below this closing speed balls do not bounce, so touching balls settle. */
const NO_BOUNCE_SPEED = 0.01

const ab = new Vector3()
const rvelSum = new Vector3()
const slip = new Vector3()
const spinVelocity = new Vector3()
const spinChange = new Vector3()

/** Friction between two balls falls as they slide faster past each other. */
function dynamicFriction(slipSpeed: number): number {
  return 0.01 + 0.108 * Math.exp(-1.088 * slipSpeed)
}

/**
 * Bounce two touching balls off each other, including throw and spin transfer.
 * Based on https://billiards.colostate.edu/technical_proofs/new/TP_A-14.pdf
 * Returns the closing speed, or 0 if they were already moving apart.
 */
export function collide(a: Ball, b: Ball): number {
  ab.copy(b.pos).sub(a.pos)
  ab.multiplyScalar(1 / ab.length())

  const closingSpeed = ab.x * (a.vel.x - b.vel.x) + ab.y * (a.vel.y - b.vel.y)
  if (closingSpeed <= 0) return 0

  // Velocity of a's surface relative to b's at the contact point.
  rvelSum.copy(a.rvel).addScaledVector(b.rvel, 1)
  spinVelocity.crossVectors(rvelSum, ab)
  slip.copy(a.vel).sub(b.vel).addScaledVector(spinVelocity, R)
  slip.addScaledVector(ab, -slip.dot(ab))
  const slipSpeed = slip.length()

  const e = closingSpeed < NO_BOUNCE_SPEED ? 0 : BALL_RESTITUTION
  const normalImpulse = ((1 + e) * closingSpeed * m) / 2
  a.vel.addScaledVector(ab, -normalImpulse / m)
  b.vel.addScaledVector(ab, normalImpulse / m)

  if (slipSpeed > 1e-8) {
    const tangentialImpulse = Math.min(dynamicFriction(slipSpeed) * normalImpulse, (m / 7) * slipSpeed)
    slip.multiplyScalar(-tangentialImpulse / slipSpeed)
    a.vel.addScaledVector(slip, 1 / m)
    b.vel.addScaledVector(slip, -1 / m)
    // Both balls receive the same turning impulse.
    spinChange.crossVectors(ab, slip).multiplyScalar(R / I)
    a.rvel.addScaledVector(spinChange, 1)
    b.rvel.addScaledVector(spinChange, 1)
  }
  a.vel.z = 0
  b.vel.z = 0
  a.state = "sliding"
  b.state = "sliding"
  return closingSpeed
}
