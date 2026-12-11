import { expect } from "vitest"
import { simulate } from "../../src/physics/simulate"
import { cueBallRails, firstBallHit, isCleanPot, isLegalHit, wasPocketed } from "../../src/shots/judge"
import type { Suggestion } from "../../src/shots/suggestion"
import { distance, type Point } from "../../src/table/geometry"
import { ballPosition, objectBalls } from "../../src/table/layout"
import { MAX_TIPS } from "../../src/table/strike"

function contains(polygon: readonly Point[], p: Point): boolean {
  return polygon.every((a, i) => {
    const b = polygon[(i + 1) % polygon.length] ?? a
    return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) >= -1e-9
  })
}

/** Play a suggestion again from scratch and confirm that it does what the screen claims. */
export function checkSuggestion(s: Suggestion): void {
  const again = simulate(s.layout, s.strike, s.aimAngle)
  expect(again.paths).toEqual(s.simulation.paths)
  expect(again.events).toEqual(s.simulation.events)

  const lowest = objectBalls(s.layout)[0]
  expect(s.target).toBe(lowest?.id)
  expect(firstBallHit(again)).toBe(s.target)
  expect(wasPocketed(again, "cue")).toBe(false)
  expect(again.reliable).toBe(true)
  expect(Math.hypot(s.strike.tipsRight, s.strike.tipsHigh)).toBeLessThanOrEqual(MAX_TIPS + 1e-9)
  expect(isLegalHit(again, s.layout, s.target)).toBe(true)

  if (s.kind === "pot") {
    expect(s.railsBeforeContact).toBe(0)
    expect(cueBallRails(again).before).toEqual([])
    expect(isCleanPot(again, lowest?.position ?? { x: 0, y: 0 }, s.target)).toBe(true)
    expect(again.pocketed).toEqual([{ ball: s.target, pocket: s.pocket }])
  } else {
    expect(cueBallRails(again).before).toHaveLength(s.railsBeforeContact)
    expect(s.railsBeforeContact).toBeLessThanOrEqual(2)
  }

  const stop = ballPosition(again.finalLayout, "cue")
  expect(stop && contains(s.landing, stop)).toBe(true)

  // The plan must follow on: each step starts from the balls the previous one left.
  let layout = again.finalLayout
  for (const step of s.plan) {
    expect(step.target).toBe(objectBalls(layout)[0]?.id)
    const start = ballPosition(layout, "cue") ?? { x: 9, y: 9 }
    expect(distance(step.simulation.paths.cue?.[0] ?? { x: 0, y: 0 }, start)).toBeLessThan(1e-9)
    expect(step.simulation.pocketed).toEqual([{ ball: step.target, pocket: step.pocket }])
    layout = step.simulation.finalLayout
  }
}
