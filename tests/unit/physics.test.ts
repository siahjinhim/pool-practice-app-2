import { describe, expect, it } from "vitest"
import { simulate, type Simulation } from "../../src/physics/simulate"
import { Ball } from "../../src/physics/engine/ball"
import { collide } from "../../src/physics/engine/collision"
import { bounceOffRail } from "../../src/physics/engine/cushion"
import { R } from "../../src/physics/engine/constants"
import { BALL_RADIUS, CENTRE_LIMIT_X, CENTRE_LIMIT_Y, distance, POCKETS } from "../../src/table/geometry"
import { type BALL_IDS, type Layout } from "../../src/table/layout"
import { seeded } from "../support/random"
import { randomTable } from "../support/randomTable"
import {
  aimForCut,
  degrees,
  direction,
  directionAfter,
  firstEvent,
  layout,
  pathOf,
  play,
  radians,
  strike,
  turn,
} from "../support/shots"

const CUTS = [10, 20, 30, 45, 60]

describe("cue ball and object ball", () => {
  it("sends the object ball along the line of centres, within a few degrees of throw", () => {
    for (const cut of CUTS.flatMap((c) => [c, -c]).concat(0)) {
      for (const high of [-2, 0, 2]) {
        for (const right of [-2, 0, 2]) {
          for (const power of [2, 5, 8]) {
            const cue = { x: -0.6, y: 0 }
            const object = { x: 0, y: 0 }
            const r = play({ cue: [-0.6, 0], 1: [0, 0] }, strike(power, high, right), aimForCut(cue, object, cut))
            const hit = firstEvent(r, "ball")
            const leaves = directionAfter(pathOf(r, 1), hit.bAt)
            expect(Math.abs(turn(direction(hit.at, hit.bAt), leaves))).toBeLessThan(7)
          }
        }
      }
    }
  })

  it("contact on the left side sends the object ball right and the cue ball left, and the mirror", () => {
    for (const cut of CUTS) {
      for (const power of [2, 5, 8]) {
        for (const high of [-2, 0, 2]) {
          for (const side of [1, -1]) {
            // side 1 contacts the object ball's left side, as seen from behind the cue ball.
            const aim = aimForCut({ x: -0.6, y: 0 }, { x: 0, y: 0 }, -side * cut)
            const r = play({ cue: [-0.6, 0], 1: [0, 0] }, strike(power, high), aim)
            const hit = firstEvent(r, "ball")
            expect(side * turn(aim, directionAfter(pathOf(r, 1), hit.bAt))).toBeLessThan(0)
            expect(side * turn(aim, directionAfter(pathOf(r, "cue"), hit.at, 0.01))).toBeGreaterThan(0)
          }
        }
      }
    }
  })

  /** How far the cue ball moves forward after contact, until it stops or touches something else. */
  const forwardTravel = (power: number, tips: number, gap: number): number => {
    const r = play({ cue: [-gap, 0], 1: [0, 0] }, strike(power, tips), 0)
    const contact = firstEvent(r, "ball").at
    const next = r.events.slice(1).find((e) => e.kind === "ball" || e.ball === "cue")
    return (next?.at.x ?? pathOf(r, "cue").at(-1)?.x ?? 0) - contact.x
  }

  /** Find the low hit that leaves no forward or back spin at contact, by looking at the cue ball's first move. */
  const stunTips = (power: number, gap: number): number => {
    let low = -3
    let high = 0
    for (let i = 0; i < 25; i++) {
      const mid = (low + high) / 2
      if (forwardTravel(power, mid, gap) > 0.001) high = mid
      else low = mid
    }
    return (low + high) / 2
  }

  it("a stun shot leaves along the tangent line", () => {
    for (const power of [5, 7, 9]) {
      const tips = stunTips(power, 0.6)
      for (const cut of [20, 30, 45, 60]) {
        // Real balls lose a little speed in the collision, so thick hits leave a few degrees forward of the tangent.
        const aim = aimForCut({ x: -0.6, y: 0 }, { x: 0, y: 0 }, cut)
        const r = play({ cue: [-0.6, 0], 1: [0, 0] }, strike(power, tips), aim)
        const hit = firstEvent(r, "ball")
        const tangent = direction(hit.at, hit.bAt) - Math.PI / 2
        expect(Math.abs(turn(tangent, directionAfter(pathOf(r, "cue"), hit.at)))).toBeLessThan(cut === 20 ? 10 : 6)
      }
    }
  })

  it("follow bends forward of the tangent line and draw bends back", () => {
    for (const cut of [20, 30, 45]) {
      const aim = aimForCut({ x: -0.4, y: 0.35 }, { x: 0, y: 0.35 }, cut)
      const finalTurn = (high: number): number => {
        const r = play({ cue: [-0.4, 0.35], 1: [0, 0.35] }, strike(7, high), aim)
        const hit = firstEvent(r, "ball")
        const tangent = direction(hit.at, hit.bAt) - Math.PI / 2
        // The direction it has settled into just before its first rail.
        const path = pathOf(r, "cue")
        const rail = r.events.find((e) => e.kind !== "ball" && e.ball === "cue")
        const end = rail?.at ?? path.at(-1) ?? hit.at
        const before = path.findLast((p) => p.t < (rail?.t ?? Infinity) && distance(p, end) > 0.1) ?? hit.at
        // Forward is towards the object ball's direction, which is anticlockwise from the tangent here.
        return turn(tangent, direction(before, end))
      }
      expect(finalTurn(2)).toBeGreaterThan(10)
      expect(finalTurn(-3)).toBeLessThan(-10)
    }
  })

  it("on a straight shot draw comes back, stun stops almost dead and follow goes forward", () => {
    // Back spin wears off on the way, so softer draws are played from closer.
    for (const [power, gap] of [[5, 0.25], [7, 0.5], [8, 0.8]] as const) {
      const travel = (tips: number): number => forwardTravel(power, tips, gap)
      expect(travel(-3)).toBeLessThan(-0.15)
      expect(Math.abs(travel(stunTips(power, gap)))).toBeLessThan(0.05)
      expect(travel(2)).toBeGreaterThan(0.2)
    }
  })

  it("a centre-ball hit picks up forward roll over distance, so a stop shot needs a low hit", () => {
    const r = play({ cue: [-1, 0], 1: [0, 0] }, strike(4), 0)
    const contact = firstEvent(r, "ball").at
    expect((pathOf(r, "cue").at(-1)?.x ?? 0) - contact.x).toBeGreaterThan(0.05)
  })
})

describe("rails", () => {
  /** Incoming and outgoing direction at the first rail, as angles from the perpendicular. Positive is to the right. */
  const rebound = (angleIn: number, s = strike(5)): { out: number; after: number } => {
    // Shoot at the top rail. Positive angleIn travels to the right on the way in.
    const a = radians(90 - angleIn)
    const start = { x: 0.6 - Math.cos(a) * 0.5, y: CENTRE_LIMIT_Y - Math.sin(a) * 0.5 }
    const r = simulate(layout({ cue: [start.x, start.y] }), s, a)
    const rail = firstEvent(r, "rail")
    const out = directionAfter(pathOf(r, "cue"), rail.at, 0.01)
    const later = directionAfter(pathOf(r, "cue"), rail.at, 0.25)
    return { out: turn(-Math.PI / 2, out), after: turn(-Math.PI / 2, later) }
  }

  it("with no side spin, the ball leaves on the opposite side of the perpendicular", () => {
    for (const angle of [5, 15, 30, 45, 60, 70]) {
      for (const power of [2, 4, 6, 8]) {
        for (const high of [-2, 0, 2]) {
          const { out, after } = rebound(angle, strike(power, high))
          expect(out).toBeGreaterThan(0)
          expect(after).toBeGreaterThan(0)
          const mirrored = rebound(-angle, strike(power, high))
          expect(mirrored.out).toBeCloseTo(-out, 6)
        }
      }
    }
  })

  it("a medium kick leaves the rail at close to a mirror angle", () => {
    for (const angle of [20, 30, 45]) {
      expect(Math.abs(rebound(angle, strike(5, 1)).after - angle)).toBeLessThan(15)
    }
  })

  it("right spin straight into a rail rebounds to the shooter's right, left spin to the left", () => {
    for (const power of [3, 5, 8]) {
      // Shooting up the table (+y), the shooter's right is +x.
      expect(rebound(0, strike(power, 0, 2)).out).toBeGreaterThan(5)
      expect(rebound(0, strike(power, 0, -2)).out).toBeLessThan(-5)
      expect(Math.abs(rebound(0, strike(power)).out)).toBeLessThan(0.01)
    }
  })
})

describe("conservation and solidity", () => {
  it("balls never pass through each other or the rails, on 400 random shots", () => {
    const random = seeded(7)
    for (let n = 0; n < 400; n++) {
      const table = randomTable(random)
      const s = strike(random(1, 10), random(-2, 2), random(-2, 2))
      const r = simulate(table, s, random(0, 2 * Math.PI))
      expect(r.reliable).toBe(true)
      const left = r.finalLayout.balls.map((b) => b.position)
      for (const [i, a] of left.entries()) {
        for (const b of left.slice(i + 1)) expect(distance(a, b)).toBeGreaterThan(2 * BALL_RADIUS - 2e-4)
      }
      for (const path of Object.values(r.paths)) {
        for (const p of path) {
          const inside = Math.abs(p.x) <= CENTRE_LIMIT_X + 1e-4 && Math.abs(p.y) <= CENTRE_LIMIT_Y + 1e-4
          const inMouth = POCKETS.some((k) => distance(k.hole.centre, p) < k.hole.radius + 0.06)
          expect(inside || inMouth, JSON.stringify(p)).toBe(true)
        }
      }
      expect(r.finalLayout.balls.length + r.pocketed.length).toBe(table.balls.length)
    }
  })

  it("moving balls stay apart during the shot, not only at the end", () => {
    const random = seeded(21)
    for (let n = 0; n < 60; n++) {
      const table = randomTable(random)
      const r = simulate(table, strike(random(4, 10), random(-2, 2)), random(0, 2 * Math.PI))
      const positionAt = (id: (typeof BALL_IDS)[number], t: number) => {
        const path = r.paths[id]
        const start = table.balls.find((b) => b.id === id)?.position
        if (!path) return start
        if (r.pocketed.some((p) => p.ball === id) && t >= (path.at(-1)?.t ?? 0)) return undefined
        const next = path.findIndex((p) => p.t > t)
        const a = path[next - 1]
        const b = path[next]
        if (!a || !b) return path.at(-1)
        const f = (t - a.t) / (b.t - a.t)
        return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }
      }
      for (let t = 0; t < 4; t += 0.021) {
        const now = table.balls.flatMap((b) => positionAt(b.id, t) ?? [])
        for (const [i, a] of now.entries()) {
          // Path points are up to 8 mm apart and stamped to the nearest step, so allow for that.
          for (const b of now.slice(i + 1)) expect(distance(a, b)).toBeGreaterThan(2 * BALL_RADIUS - 0.03)
        }
      }
    }
  })

  it("no collision or rail bounce ever adds energy", () => {
    const random = seeded(3)
    const spinning = (b: Ball): Ball => {
      const speed = random(0.05, 7)
      const a = random(0, 2 * Math.PI)
      b.vel.set(speed * Math.cos(a), speed * Math.sin(a), 0)
      const w = (1.3 * speed) / R
      b.rvel.set(random(-w, w), random(-w, w), random(-w, w))
      b.state = "sliding"
      return b
    }
    for (let n = 0; n < 20_000; n++) {
      const a = spinning(new Ball("cue", 0, 0))
      const angle = random(0, 2 * Math.PI)
      const b = new Ball(1, 2 * R * Math.cos(angle), 2 * R * Math.sin(angle))
      if (n % 2) spinning(b)
      const before = a.energy + b.energy
      collide(a, b)
      expect(a.energy + b.energy).toBeLessThanOrEqual(before * (1 + 1e-9))

      const c = spinning(new Ball("cue", 0, 0))
      const e = c.energy
      bounceOffRail(c, 0, -1)
      expect(c.energy).toBeLessThanOrEqual(e * (1 + 1e-9))
    }
  })

  it("mirrored layouts give mirrored results", () => {
    const random = seeded(11)
    const flip = (l: Layout, sx: number, sy: number): Layout => ({
      balls: l.balls.map((b) => ({ id: b.id, position: { x: sx * b.position.x, y: sy * b.position.y } })),
    })
    for (let n = 0; n < 40; n++) {
      const table = { balls: randomTable(random).balls.slice(0, 4) }
      const aim = random(0, 2 * Math.PI)
      const [power, high, right] = [random(2, 7), random(-2, 2), random(-2, 2)]
      const original = simulate(table, strike(power, high, right), aim)
      const check = (mirrored: Simulation, sx: number, sy: number): void => {
        expect(mirrored.pocketed.map((p) => p.ball)).toEqual(original.pocketed.map((p) => p.ball))
        for (const b of original.finalLayout.balls) {
          const other = mirrored.finalLayout.balls.find((o) => o.id === b.id)?.position
          expect(other?.x).toBeCloseTo(sx * b.position.x, 4)
          expect(other?.y).toBeCloseTo(sy * b.position.y, 4)
        }
      }
      // A mirror swaps left and right spin. Two mirrors are a half turn, which does not.
      check(simulate(flip(table, 1, -1), strike(power, high, -right), -aim), 1, -1)
      check(simulate(flip(table, -1, 1), strike(power, high, -right), Math.PI - aim), -1, 1)
      check(simulate(flip(table, -1, -1), strike(power, high, right), Math.PI + aim), -1, -1)
    }
  })
})

describe("pockets", () => {
  it("a ball rolled into the middle of each pocket drops", () => {
    for (const pocket of POCKETS) {
      for (const power of [2, 4, 6]) {
        const r = play({ cue: [0, 0] }, strike(power), direction({ x: 0, y: 0 }, pocket.hole.centre))
        expect(r.pocketed).toEqual([{ ball: "cue", pocket: pocket.id }])
      }
    }
  })

  it("a ball frozen to the rail can run along it into the corner", () => {
    const r = play({ cue: [0.6, CENTRE_LIMIT_Y] }, strike(4), 0)
    expect(r.pocketed).toEqual([{ ball: "cue", pocket: "top-right" }])
  })

  it("a ball rolling along the rail does not fall into the side pocket", () => {
    const r = play({ cue: [-0.6, CENTRE_LIMIT_Y - 0.002] }, strike(6), 0)
    expect(r.pocketed.some((p) => p.pocket === "top-middle")).toBe(false)
  })
})

it("the power scale sends a rolling cue ball a sensible number of table lengths", () => {
  const lengths = [2, 4, 6, 8].map((power) => {
    const path = pathOf(play({ cue: [-CENTRE_LIMIT_X, 0.1] }, strike(power), 0), "cue")
    const total = path.slice(1).reduce((sum, p, i) => sum + distance(p, path[i] ?? p), 0)
    return total / 2.54
  })
  expect(lengths[0]).toBeLessThan(lengths[1] ?? 0)
  expect(lengths[1]).toBeGreaterThan(0.8)
  expect(lengths[3]).toBeLessThan(6)
  expect(degrees(Math.PI)).toBe(180)
})
