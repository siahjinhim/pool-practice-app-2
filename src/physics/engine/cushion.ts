import type { Circle } from "../../table/geometry"
import type { Ball } from "./ball"
import { I, JAW_RESTITUTION, m, R, stronge_e_n, stronge_mu, stronge_omega_ratio } from "./constants"
import { Vector3 } from "./vector3"

/*
 * Stronge's model of a ball pressing into a springy rail: it may slide, grip,
 * or both, which is what makes side spin "take" off a cushion.
 */
const beta_n = 1.0
const beta_t = 3.5
const k_n = 1e3

const contactVelocity = new Vector3()
const spinVelocity = new Vector3()
const tangent = new Vector3()
const radius = new Vector3()
const spinChange = new Vector3()

/**
 * Bounce a ball off a straight rail. (nx, ny) points from the rail to the ball.
 * Returns the speed into the rail, or 0 if the ball was already leaving.
 */
export function bounceOffRail(ball: Ball, nx: number, ny: number): number {
  const { vel, rvel } = ball
  const speedIn = -(vel.x * nx + vel.y * ny)
  if (speedIn <= 0) return 0

  radius.set(nx * R, ny * R, 0)
  spinVelocity.crossVectors(rvel, radius)
  contactVelocity.copy(vel).sub(spinVelocity)
  const v_n0 = -speedIn
  tangent.set(contactVelocity.x + speedIn * nx, contactVelocity.y + speedIn * ny, contactVelocity.z)
  const v_t0 = tangent.length()

  const [v_tf, v_nf] = resolveStronge(-v_t0, v_n0)
  const normalChange = (v_nf - v_n0) / beta_n
  vel.x += nx * normalChange
  vel.y += ny * normalChange

  if (v_t0 > 1e-9) {
    tangent.multiplyScalar((-v_tf - v_t0) / beta_t / v_t0)
    vel.x += tangent.x
    vel.y += tangent.y
    radius.multiplyScalar(-1)
    rvel.addScaledVector(spinChange.crossVectors(radius, tangent), m / I)
  }
  ball.state = "sliding"
  return speedIn
}

/** Bounce a ball off the rounded cushion tip beside a pocket. */
export function bounceOffJaw(ball: Ball, jaw: Circle): number {
  const dx = ball.pos.x - jaw.centre.x
  const dy = ball.pos.y - jaw.centre.y
  const d = Math.hypot(dx, dy)
  const speedIn = -(ball.vel.x * dx + ball.vel.y * dy) / d
  if (speedIn <= 0) return 0
  const change = ((1 + JAW_RESTITUTION) * speedIn) / d
  ball.vel.x += dx * change
  ball.vel.y += dy * change
  ball.rvel.multiplyScalar(0.5)
  ball.state = "sliding"
  return speedIn
}

const beta_ratio = beta_t / beta_n
const eta_squared = beta_ratio / (stronge_omega_ratio * stronge_omega_ratio)
const omega_n = Math.sqrt((beta_n * k_n) / m)
const omega_t = omega_n * Math.sqrt(beta_ratio / eta_squared)
const t_c = Math.PI / (2 * omega_n)
const t_f = (1 + stronge_e_n) * t_c
const t_c_shift = (Math.PI / 2) * (1 - 1 / stronge_e_n)
const gross_slip_thresh = stronge_mu * ((1 + stronge_e_n) * beta_ratio - eta_squared / stronge_e_n)
const initial_stick_thresh = stronge_mu * eta_squared

const restitutionPhase = (t: number): number => (omega_n * t) / stronge_e_n + t_c_shift

/** Takes tangential and normal contact speeds (both negative) and returns them after the bounce. */
function resolveStronge(v_t0: number, v_n0: number): [tangential: number, normal: number] {
  const v_ratio = v_t0 / v_n0
  const v_nf = stronge_e_n * v_n0 * Math.cos(restitutionPhase(t_f))

  if (v_ratio > gross_slip_thresh) {
    return [v_t0 - stronge_mu * v_n0 * beta_ratio * (1 + stronge_e_n), v_nf]
  }

  if (v_ratio < initial_stick_thresh) {
    const t_slip = initialStickSlipTime(v_ratio)
    const v_tf =
      v_t0 * Math.cos(omega_t * t_slip) +
      stronge_mu * v_n0 * beta_ratio * stronge_e_n * (1 + Math.cos(restitutionPhase(t_slip)))
    return [v_tf, v_nf]
  }

  const t_stick = stickTime(v_ratio)
  const compressing = t_stick <= t_c
  const v_t_at_stick = compressing
    ? v_t0 - stronge_mu * beta_ratio * v_n0 * (1 - Math.cos(omega_n * t_stick))
    : v_t0 - stronge_mu * beta_ratio * v_n0 * (1 - stronge_e_n * Math.cos(restitutionPhase(t_stick)))
  const u_t_at_stick =
    ((-stronge_mu * v_n0 * eta_squared) / omega_n) *
    Math.sin(compressing ? omega_n * t_stick : restitutionPhase(t_stick))

  const t_slip = slipStickSlipTime(v_ratio, v_n0, u_t_at_stick, v_t_at_stick, t_stick)
  const v_t_stick_to_slip =
    omega_t * u_t_at_stick * Math.sin(omega_t * (t_slip - t_stick)) +
    v_t_at_stick * Math.cos(omega_t * (t_slip - t_stick))
  return [
    v_t_stick_to_slip + beta_t * stronge_mu * v_n0 * stronge_e_n * (1 + Math.cos(restitutionPhase(t_slip))),
    v_nf,
  ]
}

function initialStickSlipTime(v_ratio: number): number {
  const eps = 1e-9
  if (Math.abs(v_ratio) < eps) return t_f
  if (Math.abs(v_ratio - initial_stick_thresh) < eps) return t_c
  const root = bisect(
    (t) =>
      Math.abs(v_ratio * Math.sin(omega_t * t)) -
      stronge_mu * eta_squared * (omega_t / omega_n) * Math.sin(restitutionPhase(t)),
    t_c,
    t_f,
  )
  return Math.max(t_c, Math.min(t_f, root))
}

function stickTime(v_ratio: number): number {
  const clampUnit = (x: number): number => Math.max(-1, Math.min(1, x))
  if (v_ratio <= stronge_mu * beta_ratio) {
    const x = (v_ratio / stronge_mu - beta_ratio) / (eta_squared - beta_ratio)
    return t_c * (2 / Math.PI) * Math.acos(clampUnit(x))
  }
  const x = (v_ratio / stronge_mu - beta_ratio) / (eta_squared / stronge_e_n - stronge_e_n * beta_ratio)
  return t_c * (2 / Math.PI) * (Math.acos(clampUnit(x)) - t_c_shift) * stronge_e_n
}

function slipStickSlipTime(v_ratio: number, v_n0: number, u_t: number, v_t: number, t_stick: number): number {
  const eps = 1e-9
  if (Math.abs(v_ratio - initial_stick_thresh) < eps) return t_c
  if (Math.abs(v_ratio - gross_slip_thresh) < eps) return t_f
  const root = bisect(
    (t) =>
      Math.abs(
        (omega_n / (stronge_mu * v_n0)) *
          (u_t * Math.cos(omega_t * (t - t_stick)) - (v_t / omega_t) * Math.sin(omega_t * (t - t_stick))),
      ) -
      eta_squared * Math.sin(restitutionPhase(t)),
    t_c,
    t_f,
  )
  return Math.max(t_stick, Math.min(t_f, root))
}

function bisect(func: (t: number) => number, low: number, high: number): number {
  let a = low
  let b = high
  if (func(a) * func(b) > 0) return b
  for (let i = 0; i < 50; i++) {
    const mid = (a + b) / 2
    const value = func(mid)
    if (Math.abs(value) < 1e-9) return mid
    if (func(a) * value < 0) b = mid
    else a = mid
  }
  return (a + b) / 2
}
