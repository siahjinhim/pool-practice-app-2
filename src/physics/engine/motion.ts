import type { Ball } from "./ball"
import { g, muS, R, ROLLING_DECELERATION, SPIN_DECELERATION } from "./constants"

/** Below these, a ball counts as rolling without slipping, or as stopped. */
const SLIP_EPSILON = 1e-6
const SPEED_EPSILON = 1e-4

/**
 * Move a ball freely for t seconds. A struck or hit ball first slides, with
 * friction turning slip into roll, then rolls to a stop.
 */
export function moveBall(ball: Ball, t: number): void {
  let remaining = t
  if (ball.state === "sliding") remaining = slide(ball, remaining)
  if (ball.state === "rolling" && remaining > 0) roll(ball, remaining)
  decaySideSpin(ball, t)
}

/** Returns the time left over if the ball starts to roll part way through. */
function slide(ball: Ball, t: number): number {
  const { pos, vel, rvel } = ball
  // Velocity of the ball's surface where it touches the cloth.
  const slipX = vel.x - R * rvel.y
  const slipY = vel.y + R * rvel.x
  const slip = Math.hypot(slipX, slipY)
  if (slip < SLIP_EPSILON) {
    startRolling(ball)
    return t
  }
  const ux = slipX / slip
  const uy = slipY / slip
  // Friction slows the ball and turns it, which removes slip 3.5 times as fast.
  const a = muS * g
  const slideTime = Math.min(t, slip / (3.5 * a))
  pos.x += vel.x * slideTime - 0.5 * a * ux * slideTime * slideTime
  pos.y += vel.y * slideTime - 0.5 * a * uy * slideTime * slideTime
  vel.x -= a * ux * slideTime
  vel.y -= a * uy * slideTime
  const spinRate = ((5 / 2) * a) / R
  rvel.x -= spinRate * uy * slideTime
  rvel.y += spinRate * ux * slideTime
  if (slideTime < t) startRolling(ball)
  return t - slideTime
}

function startRolling(ball: Ball): void {
  ball.state = "rolling"
  ball.rvel.x = -ball.vel.y / R
  ball.rvel.y = ball.vel.x / R
  if (Math.hypot(ball.vel.x, ball.vel.y) < SPEED_EPSILON) stopBall(ball)
}

function roll(ball: Ball, t: number): void {
  const { pos, vel, rvel } = ball
  const speed = Math.hypot(vel.x, vel.y)
  const rollTime = Math.min(t, speed / ROLLING_DECELERATION)
  const newSpeed = speed - ROLLING_DECELERATION * rollTime
  const travelled = ((speed + newSpeed) / 2) * rollTime
  if (speed > 0) {
    pos.x += (vel.x / speed) * travelled
    pos.y += (vel.y / speed) * travelled
  }
  if (newSpeed < SPEED_EPSILON) {
    stopBall(ball)
    return
  }
  const scale = newSpeed / speed
  vel.x *= scale
  vel.y *= scale
  rvel.x = -vel.y / R
  rvel.y = vel.x / R
}

function decaySideSpin(ball: Ball, t: number): void {
  const z = ball.rvel.z
  ball.rvel.z = Math.sign(z) * Math.max(0, Math.abs(z) - SPIN_DECELERATION * t)
}

export function stopBall(ball: Ball): void {
  ball.vel.set(0, 0, 0)
  ball.rvel.set(0, 0, 0)
  ball.state = "stationary"
}
