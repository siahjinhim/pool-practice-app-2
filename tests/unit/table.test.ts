import { describe, expect, it } from "vitest"
import { BALL_RADIUS, CENTRE_LIMIT_X, CENTRE_LIMIT_Y, distance, type PocketId, pocketById } from "../../src/table/geometry"
import { BALL_IDS, ballPosition, EMPTY_LAYOUT, isLegalLayout, objectBalls, placeBall, removeBall } from "../../src/table/layout"
import { newId } from "../../src/table/newId"
import { BadData, readLayout } from "../../src/table/parse"
import { pocketName } from "../../src/table/pocketNames"
import { clampTips, describePower, describeSpin } from "../../src/table/strike"
import { seeded } from "../support/random"
import { layout } from "../support/shots"

describe("placing balls", () => {
  it("never leaves balls overlapping or off the table, however badly they are dropped", () => {
    const random = seeded(3)
    for (let round = 0; round < 300; round++) {
      // Half the rounds drop everything into one small heap in a random spot, often a corner.
      const heap = round % 2 === 0 ? { x: random(-1.4, 1.4), y: random(-0.8, 0.8) } : null
      let now = EMPTY_LAYOUT
      for (let i = 0; i < 25; i++) {
        const id = BALL_IDS[Math.floor(random(0, BALL_IDS.length))] ?? "cue"
        const at = heap ? { x: heap.x + random(-0.08, 0.08), y: heap.y + random(-0.08, 0.08) } : { x: random(-1.6, 1.6), y: random(-1, 1) }
        now = placeBall(now, id, at)
        expect(isLegalLayout(now), JSON.stringify(now)).toBe(true)
      }
    }
  })

  it("lets balls freeze to a rail, to a corner and to each other", () => {
    let now = placeBall(EMPTY_LAYOUT, 1, { x: 0.3, y: 9 })
    expect(ballPosition(now, 1)).toEqual({ x: 0.3, y: CENTRE_LIMIT_Y })
    now = placeBall(now, 2, { x: 0.3 + 2 * BALL_RADIUS + 0.002, y: 0.63 })
    expect(distance({ x: 0.3, y: CENTRE_LIMIT_Y }, ballPosition(now, 2) ?? { x: 0, y: 0 })).toBeCloseTo(2 * BALL_RADIUS, 6)
    now = placeBall(now, 3, { x: 5, y: -5 })
    expect(ballPosition(now, 3)).toEqual({ x: CENTRE_LIMIT_X, y: -CENTRE_LIMIT_Y })
  })

  it("keeps each ball once, and lists numbered balls lowest first", () => {
    let now = layout({ 9: [0, 0], cue: [0.5, 0], 2: [-0.5, 0] })
    now = placeBall(now, 9, { x: 0.2, y: 0.2 })
    expect(now.balls).toHaveLength(3)
    expect(objectBalls(now).map((b) => b.id)).toEqual([2, 9])
    expect(removeBall(now, 2).balls).toHaveLength(2)
  })

  it("refuses saved layouts that could not exist", () => {
    const ball = (id: unknown, x: unknown, y: unknown): object => ({ id, position: { x, y } })
    for (const balls of [[ball(1, 0, 0), ball(1, 0.5, 0)], [ball(1, 0, 0), ball(2, 0.01, 0)], [ball(1, 1.5, 0)], [ball(11, 0, 0)], [ball(1, "0", 0)], [ball(1, NaN, 0)], "x"]) {
      expect(() => readLayout({ balls })).toThrow(BadData)
    }
  })
})

describe("words", () => {
  it("describes spin and power", () => {
    expect(describeSpin({ tipsHigh: -1, tipsRight: -0.5 })).toBe("one tip low, half a tip left")
    expect(describeSpin({ tipsHigh: 2.5, tipsRight: 0 })).toBe("two and a half tips high")
    expect(describeSpin({ tipsHigh: 0.1, tipsRight: 0 })).toBe("centre ball")
    expect(describePower(4)).toBe("4/10, soft")
    expect(describePower(10)).toBe("10/10, break speed")
  })

  it("keeps the tip on the safe part of the cue ball", () => {
    const { tipsRight, tipsHigh } = clampTips(6, 8)
    expect(tipsRight).toBeCloseTo(1.8)
    expect(tipsHigh).toBeCloseTo(2.4)
  })

  it("names pockets as they appear on a phone, where the table stands on its end", () => {
    const ids: PocketId[] = ["top-left", "top-middle", "top-right", "bottom-left", "bottom-middle", "bottom-right"]
    for (const id of ids) {
      const { x, y } = pocketById(id).hole.centre
      // Turning the picture a quarter turn left puts +x at the top and +y on the left.
      const words = pocketName(id, "portrait")
      if (id.endsWith("middle")) expect(words).toBe(`${y > 0 ? "left" : "right"} side pocket`)
      else expect(words).toBe(`${x > 0 ? "top" : "bottom"} ${y > 0 ? "left" : "right"} corner`)
    }
  })

  it("makes proper, different ids", () => {
    const ids = Array.from({ length: 1000 }, newId)
    expect(new Set(ids).size).toBe(1000)
    for (const id of ids) expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})
