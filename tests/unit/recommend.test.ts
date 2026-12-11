import { describe, expect, it } from "vitest"
import { EXAMPLE_LAYOUTS } from "../../scripts/shot-layouts"
import { simulate } from "../../src/physics/simulate"
import { explain } from "../../src/shots/explain"
import { cueBallRails, isCleanPot, wasPocketed } from "../../src/shots/judge"
import { directAims } from "../../src/shots/kicks"
import { pocketWindow, potOptions } from "../../src/shots/pots"
import { FULL_GRID, searchPots } from "../../src/shots/potSearch"
import { recommend } from "../../src/shots/recommend"
import type { Suggestion } from "../../src/shots/suggestion"
import { CENTRE_LIMIT_X, CENTRE_LIMIT_Y, POCKETS } from "../../src/table/geometry"
import { ballPosition, type Layout } from "../../src/table/layout"
import { checkSuggestion } from "../support/checkSuggestion"
import { seeded } from "../support/random"
import { randomTable } from "../support/randomTable"
import { layout, strike } from "../support/shots"

function suggest(l: Layout): Suggestion {
  const advice = recommend(l)
  if (advice.kind === "none") throw new Error(advice.message)
  checkSuggestion(advice.suggestion)
  return advice.suggestion
}

const exampleNamed = (name: string): Layout => {
  const found = EXAMPLE_LAYOUTS.find((e) => e.name === name)
  if (!found) throw new Error(`No example called ${name}`)
  return found.layout
}

describe("recommended shots", () => {
  it("easy straight shot: a soft pot with no side spin", () => {
    const s = suggest(layout({ cue: [0.1, 0], 1: [0.62, 0.27], 2: [1.0, -0.35] }))
    expect(s).toMatchObject({ kind: "pot", pocket: "top-right" })
    expect(s.strike.tipsRight).toBe(0)
    expect(s.strike.power).toBeLessThanOrEqual(5)
  })

  it("blocked path to the near pocket: never suggests that pocket", () => {
    const blocked = exampleNamed("Near pocket blocked, use another")
    expect(potOptions(blocked, 1).map((o) => o.pocket)).not.toContain("top-right")
    const s = suggest(blocked)
    expect(s.pocket).not.toBe("top-right")
  })

  it("hidden ball: finds a one-rail kick", () => {
    const hidden = exampleNamed("One-rail kick, hidden behind a wall")
    expect(directAims(hidden, 1)).toEqual([])
    expect(suggest(hidden)).toMatchObject({ kind: "kick", railsBeforeContact: 1, plan: [] })
  })

  it("calls a kick across to a ball frozen on the cue ball's own rail a one-rail kick", () => {
    const s = suggest(layout({ cue: [-CENTRE_LIMIT_X, 0.487], 2: [-CENTRE_LIMIT_X, -0.3], 8: [-CENTRE_LIMIT_X, 0.356] }))
    expect(s.kind).toBe("kick")
    expect(s.railsBeforeContact).toBe(1)
  })

  it("hidden ball with the one-rail routes shut: finds a two-rail kick", () => {
    expect(suggest(exampleNamed("Two-rail kick, both simple rails shut off"))).toMatchObject({
      kind: "kick",
      railsBeforeContact: 2,
    })
  })

  it("obvious scratch: avoids it, and stays clear when hit a little wrong", () => {
    const risky = exampleNamed("Obvious scratch to avoid")
    // The trap is real: a firm follow shot pots the ball and then scratches.
    const trap = searchPots(risky, { target: 1, next: 2, after: null }, FULL_GRID)[0]
    if (!trap) throw new Error("The pot should be possible")
    const scratches = [5, 6, 7].some((p) => wasPocketed(simulate(risky, strike(p, 3), trap.aimAngle), "cue"))
    expect(scratches).toBe(true)
    const s = suggest(risky)
    for (const aim of [-0.001, 0, 0.001]) {
      for (const power of [-0.4, 0, 0.4]) {
        const shot = simulate(risky, { ...s.strike, power: s.strike.power + power }, s.aimAngle + aim)
        expect(wasPocketed(shot, "cue")).toBe(false)
      }
    }
  })

  it("last ball: no position needed, so a plain soft pot", () => {
    const s = suggest(layout({ cue: [0.3, 0.2], 9: [1.0, 0.4] }))
    expect(s.kind).toBe("pot")
    expect(s.plan).toEqual([])
    expect(Math.abs(s.strike.tipsRight)).toBe(0)
    expect(s.strike.power).toBeLessThanOrEqual(5)
  })

  it("last ball along the rail: stops the cue ball before it can roll up to the side pocket", () => {
    const s = suggest(exampleNamed("Last ball, close to the rail"))
    const stop = ballPosition(s.simulation.finalLayout, "cue")
    expect(stop?.x).toBeGreaterThan(0.2)
  })

  it("prefers a one-rail follow over a many-rail power draw that also gets position", () => {
    const natural = exampleNamed("Short cut with a natural one-rail route")
    const run = { target: 1, next: 2, after: 3 } as const
    const powerDraws = searchPots(natural, run, {
      pockets: 1,
      strikes: [8, 8.5, 9, 9.5].flatMap((p) => [-2, -2.5, -3].map((h) => strike(p, h))),
    }).filter((c) => cueBallRails(c.simulation).after.length >= 4 && potOptions(c.simulation.finalLayout, 2).length > 0)
    expect(powerDraws.length).toBeGreaterThan(0)

    const s = suggest(natural)
    expect(cueBallRails(s.simulation).after).toHaveLength(1)
    expect(s.strike.tipsHigh).toBeGreaterThanOrEqual(0)
    const chosen = searchPots(natural, run, { pockets: 1, strikes: [s.strike] })[0]
    expect(chosen?.cost).toBeLessThan(Math.min(...powerDraws.map((c) => c.cost)) - 3)
  })

  it("reachable but not pottable: says so and offers a legal hit", () => {
    const s = suggest(exampleNamed("Seen but not pottable"))
    expect(s.kind).toBe("hit")
    expect(explain(s)).toContain("No good pot found")
  })

  it("fully boxed in: says nothing was found instead of inventing a shot", () => {
    const D = 0.0572
    const ring = [0, 1, 2, 3, 4, 5].map((k) => [D * Math.cos((k * Math.PI) / 3), D * Math.sin((k * Math.PI) / 3)] as const)
    const [a, b, c, d, e, f] = ring
    if (!a || !b || !c || !d || !e || !f) throw new Error("ring")
    const advice = recommend(layout({ cue: [0, 0], 1: [0.9, 0.3], 2: a, 3: b, 4: c, 5: d, 6: e, 7: f }))
    expect(advice).toMatchObject({ kind: "none" })
  })

  it("asks for the missing balls instead of failing", () => {
    expect(recommend(layout({}))).toMatchObject({ kind: "none", message: expect.stringContaining("cue ball") })
    expect(recommend(layout({ cue: [0, 0] }))).toMatchObject({ kind: "none", message: expect.stringContaining("numbered") })
    expect(recommend(layout({ cue: [0, 0], 1: [0.01, 0] }))).toMatchObject({ kind: "none" })
  })

  it("every review layout gets a suggestion that does what it claims", () => {
    for (const { layout: l } of EXAMPLE_LAYOUTS) suggest(l)
  })

  it("60 random tables, with frozen balls: every suggestion does what it claims", () => {
    const random = seeded(99)
    const kinds = { pot: 0, kick: 0, hit: 0, none: 0 }
    for (let i = 0; i < 60; i++) {
      const advice = recommend(randomTable(random))
      if (advice.kind === "none") {
        kinds.none++
        continue
      }
      kinds[advice.suggestion.kind]++
      checkSuggestion(advice.suggestion)
    }
    expect(kinds.pot).toBeGreaterThan(20)
    expect(kinds.kick).toBeGreaterThan(0)
  })

  it("a mirrored table gets the mirrored shot", () => {
    const original = suggest(layout({ cue: [0.35, 0.1], 1: [0.85, 0.25], 2: [0.5, -0.45] }))
    const mirrored = suggest(layout({ cue: [0.35, -0.1], 1: [0.85, -0.25], 2: [0.5, 0.45] }))
    expect(mirrored.pocket).toBe("bottom-right")
    expect(mirrored.strike.power).toBe(original.strike.power)
    expect(mirrored.strike.tipsHigh).toBe(original.strike.tipsHigh)
    expect(mirrored.strike.tipsRight + original.strike.tipsRight).toBe(0)
    const a = ballPosition(original.simulation.finalLayout, "cue")
    const b = ballPosition(mirrored.simulation.finalLayout, "cue")
    expect(b?.y).toBeCloseTo(-(a?.y ?? 9), 5)
  })
})

describe("pocket openings", () => {
  it("any direction inside the calculated window drops the ball cleanly", () => {
    const random = seeded(5)
    let checked = 0
    while (checked < 400) {
      const start = { x: random(-1, 1) * CENTRE_LIMIT_X, y: random(-1, 1) * CENTRE_LIMIT_Y }
      const pocket = POCKETS[Math.floor(random(0, 5.999))]
      const window = pocket && pocketWindow(start, pocket)
      if (!window || window.to - window.from < 0.002) continue
      checked++
      const aim = window.from + (window.to - window.from) * random(0.05, 0.95)
      const shot = simulate({ balls: [{ id: "cue", position: start }] }, strike(6), aim)
      expect(shot.events[0]).toMatchObject({ kind: "pocketed", pocket: pocket.id })
      expect(isCleanPot(shot, start, "cue")).toBe(true)
    }
  })
})
