import type { PocketId, Point } from "../table/geometry"
import type { BallId, Layout } from "../table/layout"
import { MAX_TIPS, type CueStrike } from "../table/strike"
import { Ball } from "./engine/ball"
import { cueStrike } from "./engine/strike"
import { Table, type RailId } from "./engine/table"

export type { RailId } from "./engine/table"

/*
 * The only door into the physics engine. To replace the engine, keep
 * `simulate` and its types and rewrite what is behind them.
 */

/** A point on a ball's route, with the time it got there in seconds. */
export type PathPoint = Point & { t: number }

export type ShotEvent =
  /** at and bAt are where the two balls were at contact. bVelocity is b's velocity just after it. */
  | { kind: "ball"; t: number; a: BallId; b: BallId; at: Point; bAt: Point; speed: number; bVelocity: Point }
  | { kind: "rail"; t: number; ball: BallId; rail: RailId; at: Point; speed: number }
  | { kind: "jaw"; t: number; ball: BallId; pocket: PocketId; at: Point; speed: number }
  | { kind: "pocketed"; t: number; ball: BallId; pocket: PocketId; at: Point }

export type Simulation = {
  /** One route per ball that moved. Empty when paths were not recorded. */
  paths: Partial<Record<BallId, PathPoint[]>>
  events: ShotEvent[]
  /** Where the balls still on the table came to rest. */
  finalLayout: Layout
  pocketed: { ball: BallId; pocket: PocketId }[]
  /** False if the engine gave up, for example on a jammed cluster. Do not show such a result. */
  reliable: boolean
}

export type SimulateOptions = {
  /** Turn off for searching, where only events and final positions matter. */
  recordPaths?: boolean
  /** Stop early when this returns true. Ball positions are then not final. */
  stopWhen?: (event: ShotEvent) => boolean
}

const STEP = 1 / 256
const MAX_SECONDS = 40
/** Balls nudged more gently than this make no visible contact. */
const FAINT_CONTACT = 0.003
const PATH_SPACING = 0.008

/** Cue ball speed in m/s for power 1-10. Each step is 35% faster: 1 is 0.55 m/s, 4 is 1.35 m/s, 7 is 3.3 m/s, 10 is 8.2 m/s. */
export function powerToSpeed(power: number): number {
  return 0.55 * 1.35 ** (power - 1)
}

/** Three tips from centre is 45% of the ball's radius, close to the miscue limit. */
const TIP_OFFSET = 0.45 / MAX_TIPS

/**
 * Play a shot. aimAngle is the cue ball's direction in radians, measured
 * anticlockwise from the +x direction.
 */
export function simulate(
  layout: Layout,
  strike: CueStrike,
  aimAngle: number,
  { recordPaths = true, stopWhen }: SimulateOptions = {},
): Simulation {
  const balls = layout.balls.map((b) => new Ball(b.id, b.position.x, b.position.y))
  const cue = balls.find((b) => b.id === "cue")
  if (!cue) throw new Error("A shot needs the cue ball on the table")

  const events: ShotEvent[] = []
  const pocketed: Simulation["pocketed"] = []
  const recorder = recordPaths ? new PathRecorder(balls) : null
  let t = 0
  let stopped = false

  const record = (event: ShotEvent): void => {
    events.push(event)
    if (stopWhen?.(event)) stopped = true
  }
  const at = (ball: Ball): Point => ({ x: ball.pos.x, y: ball.pos.y })

  const table = new Table(balls, {
    ballContact(a, b, speed) {
      recorder?.mark(a, t)
      recorder?.mark(b, t)
      if (speed < FAINT_CONTACT) return
      const [first, second] = b.id === "cue" ? [b, a] : [a, b]
      record({ kind: "ball", t, a: first.id, b: second.id, at: at(first), bAt: at(second), speed, bVelocity: { x: second.vel.x, y: second.vel.y } })
    },
    railContact(ball, rail, speed) {
      recorder?.mark(ball, t)
      if (speed >= FAINT_CONTACT) record({ kind: "rail", t, ball: ball.id, rail, at: at(ball), speed })
    },
    jawContact(ball, pocket, speed) {
      recorder?.mark(ball, t)
      if (speed >= FAINT_CONTACT) record({ kind: "jaw", t, ball: ball.id, pocket, at: at(ball), speed })
    },
    pocketed(ball, pocket) {
      recorder?.mark(ball, t)
      pocketed.push({ ball: ball.id, pocket })
      record({ kind: "pocketed", t, ball: ball.id, pocket, at: at(ball) })
    },
  })

  cueStrike(cue, aimAngle, powerToSpeed(strike.power), strike.tipsRight * TIP_OFFSET, strike.tipsHigh * TIP_OFFSET)
  while (table.moving && !stopped && !table.unstable && t < MAX_SECONDS) {
    table.advance(STEP)
    t += STEP
    recorder?.sample(t)
  }

  return {
    paths: recorder?.finish(t) ?? {},
    events,
    finalLayout: {
      balls: balls.filter((b) => b.state !== "pocketed").map((b) => ({ id: b.id, position: at(b) })),
    },
    pocketed,
    reliable: !table.unstable && t < MAX_SECONDS,
  }
}

class PathRecorder {
  private readonly balls: readonly Ball[]
  private readonly paths: PathPoint[][]

  constructor(balls: readonly Ball[]) {
    this.balls = balls
    this.paths = balls.map((b) => [{ x: b.pos.x, y: b.pos.y, t: 0 }])
  }

  /** Always keep the exact point where something happened. */
  mark(ball: Ball, t: number): void {
    this.add(this.balls.indexOf(ball), t, 1e-5)
  }

  sample(t: number): void {
    for (const [i, ball] of this.balls.entries()) if (ball.moving) this.add(i, t, PATH_SPACING)
  }

  private add(i: number, t: number, minimumMove: number): void {
    const ball = this.balls[i]
    const path = this.paths[i]
    const last = path?.at(-1)
    if (!ball || !path || !last) return
    if (Math.hypot(ball.pos.x - last.x, ball.pos.y - last.y) >= minimumMove) {
      path.push({ x: ball.pos.x, y: ball.pos.y, t })
    }
  }

  finish(t: number): Simulation["paths"] {
    const result: Simulation["paths"] = {}
    for (const [i, ball] of this.balls.entries()) {
      if (ball.state !== "pocketed") this.add(i, t, 1e-5)
      const path = this.paths[i]
      if (path && path.length > 1) result[ball.id] = path
    }
    return result
  }
}
