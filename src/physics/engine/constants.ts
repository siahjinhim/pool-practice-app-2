import { BALL_RADIUS } from "../../table/geometry"

export const R = BALL_RADIUS
/** Ball mass in kg. */
export const m = 0.17
export const g = 9.8
/** Moment of inertia of a solid ball. */
export const I = (2 / 5) * m * R * R

/** Sliding friction between ball and cloth. */
export const muS = 0.2
/** Rolling friction between ball and cloth, for medium cloth. */
export const mu = 0.013
/** Contact patch length that sets how fast side spin dies away. */
export const rho = 0.045

/** How fast a rolling ball slows, in m/s². */
export const ROLLING_DECELERATION = (mu / Math.SQRT2) * g
/** How fast side spin dies away, in rad/s². */
export const SPIN_DECELERATION = ((5 / 2) * ((2 / 3) * mu * g * rho)) / (R * R)

/** Ball to ball bounce. */
export const BALL_RESTITUTION = 0.925

/** Stronge rail model. */
export const stronge_omega_ratio = 1.76
export const stronge_e_n = 0.77
export const stronge_mu = 0.25

/** How much a ball bounces off the rounded cushion tip at a pocket. */
export const JAW_RESTITUTION = 0.72
