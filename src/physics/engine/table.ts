import {
  CENTRE_LIMIT_X,
  CENTRE_LIMIT_Y,
  LONG_RAIL_SPAN,
  POCKETS,
  SHORT_RAIL_SPAN,
  type Circle,
  type PocketId,
} from "../../table/geometry"
import type { Ball } from "./ball"
import { R } from "./constants"
import { collide } from "./collision"
import { bounceOffJaw, bounceOffRail } from "./cushion"
import { moveBall } from "./motion"

export type RailId = "top" | "bottom" | "left" | "right"

/** Something a ball can touch during a step. */
type Contact =
  | { kind: "ball"; a: Ball; b: Ball }
  | { kind: "rail"; ball: Ball; rail: RailId }
  | { kind: "jaw"; ball: Ball; jaw: Circle; pocket: PocketId }
  | { kind: "pocket"; ball: Ball; pocket: PocketId }

export interface ContactListener {
  ballContact(a: Ball, b: Ball, speed: number): void
  railContact(ball: Ball, rail: RailId, speed: number): void
  jawContact(ball: Ball, pocket: PocketId, speed: number): void
  pocketed(ball: Ball, pocket: PocketId): void
}

const RAIL_NORMALS: Record<RailId, readonly [number, number]> = {
  top: [0, -1],
  bottom: [0, 1],
  right: [-1, 0],
  left: [1, 0],
}

/** Two balls touch when their centres are this far apart. */
const TOUCH_SQ = 4 * R * R
/** More contacts than this in one step means a jammed cluster the model cannot settle. */
const MAX_CONTACTS_PER_STEP = 200
/** Balls pressed together but closing slower than this (in m/s) are at rest against each other. */
const RESTING_SPEED = 1e-7

export class Table {
  readonly balls: readonly Ball[]
  /** Set if a step had to be cut short. Such results must not be trusted. */
  unstable = false
  private readonly listener: ContactListener

  constructor(balls: readonly Ball[], listener: ContactListener) {
    this.balls = balls
    this.listener = listener
  }

  get moving(): boolean {
    return this.balls.some((b) => b.moving)
  }

  /** Move everything forward by t seconds, resolving contacts in the order they happen. */
  advance(t: number): void {
    let remaining = t
    for (let i = 0; i < MAX_CONTACTS_PER_STEP; i++) {
      const next = this.earliestContact(remaining)
      const step = next ? next.time : remaining
      if (step > 0) for (const ball of this.balls) if (ball.moving) moveBall(ball, step)
      if (!next) return
      this.resolve(next.contact)
      remaining -= step
    }
    this.unstable = true
  }

  private resolve(contact: Contact): void {
    switch (contact.kind) {
      case "ball":
        this.listener.ballContact(contact.a, contact.b, collide(contact.a, contact.b))
        return
      case "rail": {
        const [nx, ny] = RAIL_NORMALS[contact.rail]
        this.listener.railContact(contact.ball, contact.rail, bounceOffRail(contact.ball, nx, ny))
        return
      }
      case "jaw":
        this.listener.jawContact(contact.ball, contact.pocket, bounceOffJaw(contact.ball, contact.jaw))
        return
      case "pocket":
        contact.ball.state = "pocketed"
        this.listener.pocketed(contact.ball, contact.pocket)
        contact.ball.vel.set(0, 0, 0)
        contact.ball.rvel.set(0, 0, 0)
    }
  }

  private earliestContact(within: number): { time: number; contact: Contact } | null {
    let time = Infinity
    let contact: Contact | null = null
    const consider = (t: number, make: () => Contact): void => {
      if (t <= within && t < time) {
        time = t
        contact = make()
      }
    }
    const { balls } = this
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i] as Ball
      if (a.state === "pocketed") continue
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j] as Ball
        if (b.state === "pocketed" || !(a.moving || b.moving)) continue
        const t = timeToTouch(a.pos.x - b.pos.x, a.pos.y - b.pos.y, a.vel.x - b.vel.x, a.vel.y - b.vel.y, TOUCH_SQ)
        consider(t, () => ({ kind: "ball", a, b }))
      }
      if (a.moving) edgeContacts(a, within, consider)
    }
    return contact ? { time, contact } : null
  }
}

/** When a moving point first gets within a given distance of a fixed one. Infinity if it is moving away or misses. */
function timeToTouch(dx: number, dy: number, vx: number, vy: number, reachSq: number): number {
  const approach = dx * vx + dy * vy
  if (approach > -RESTING_SPEED * Math.sqrt(reachSq)) return Infinity
  const gap = dx * dx + dy * dy - reachSq
  if (gap <= 0) return 0
  const speedSq = vx * vx + vy * vy
  const discriminant = approach * approach - speedSq * gap
  if (discriminant < 0) return Infinity
  return (-approach - Math.sqrt(discriminant)) / speedSq
}

function edgeContacts(ball: Ball, within: number, consider: (t: number, make: () => Contact) => void): void {
  const { x, y } = ball.pos
  const { x: vx, y: vy } = ball.vel
  if (Math.abs(x + vx * within) < CENTRE_LIMIT_X && Math.abs(y + vy * within) < CENTRE_LIMIT_Y) return

  if (vy !== 0) {
    const t = Math.max(0, (Math.sign(vy) * CENTRE_LIMIT_Y - y) / vy)
    const along = Math.abs(x + vx * t)
    if (along >= LONG_RAIL_SPAN.from && along <= LONG_RAIL_SPAN.to) {
      consider(t, () => ({ kind: "rail", ball, rail: vy > 0 ? "top" : "bottom" }))
    }
  }
  if (vx !== 0) {
    const t = Math.max(0, (Math.sign(vx) * CENTRE_LIMIT_X - x) / vx)
    if (Math.abs(y + vy * t) <= SHORT_RAIL_SPAN) {
      consider(t, () => ({ kind: "rail", ball, rail: vx > 0 ? "right" : "left" }))
    }
  }
  for (const pocket of POCKETS) {
    const { hole, jaws } = pocket
    consider(timeToTouch(x - hole.centre.x, y - hole.centre.y, vx, vy, hole.radius ** 2), () => ({
      kind: "pocket",
      ball,
      pocket: pocket.id,
    }))
    for (const jaw of jaws) {
      consider(timeToTouch(x - jaw.centre.x, y - jaw.centre.y, vx, vy, (jaw.radius + R) ** 2), () => ({
        kind: "jaw",
        ball,
        jaw,
        pocket: pocket.id,
      }))
    }
  }
}
