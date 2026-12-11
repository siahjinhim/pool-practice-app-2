import type { Point } from "./geometry"
import { BALL_IDS, isLegalLayout, type BallId, type Layout } from "./layout"
import { MAX_POWER, MAX_TIPS, MIN_POWER, type CueStrike } from "./strike"

/** Thrown when outside data is not what the app expects. The message is safe to show. */
export class BadData extends Error {}

/*
 * Small readers for data from files, storage or the network. Each takes an
 * unknown value and either returns the right type or throws BadData.
 */
export function readObject(value: unknown, what: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new BadData(`${what} is missing or damaged.`)
  return value as Record<string, unknown>
}

export function readArray<T>(value: unknown, what: string, limit: number, read: (item: unknown) => T): T[] {
  if (!Array.isArray(value)) throw new BadData(`${what} is missing or damaged.`)
  if (value.length > limit) throw new BadData(`${what} has too many entries.`)
  return value.map(read)
}

export function readText(value: unknown, what: string, limit: number): string {
  if (typeof value !== "string") throw new BadData(`${what} is missing or damaged.`)
  if (value.length > limit) throw new BadData(`${what} is too long.`)
  return value
}

export function readNumber(value: unknown, what: string, low: number, high: number): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < low || value > high) {
    throw new BadData(`${what} is not a sensible number.`)
  }
  return value
}

export function readChoice<T extends string | number>(value: unknown, what: string, choices: readonly T[]): T {
  const found = choices.find((c) => c === value)
  if (found === undefined) throw new BadData(`${what} is not one the app knows.`)
  return found
}

export function readDate(value: unknown, what: string): string {
  const text = readText(value, what, 40)
  const time = Date.parse(text)
  if (Number.isNaN(time)) throw new BadData(`${what} is not a date.`)
  return new Date(time).toISOString()
}

/** Anywhere on the table or its surround. */
export function readPoint(value: unknown, what: string): Point {
  const p = readObject(value, what)
  return { x: readNumber(p.x, what, -2, 2), y: readNumber(p.y, what, -2, 2) }
}

export function readLayout(value: unknown): Layout {
  const balls = readArray(readObject(value, "The ball layout").balls, "The ball layout", BALL_IDS.length, (item) => {
    const ball = readObject(item, "A ball")
    return { id: readChoice<BallId>(ball.id, "A ball", BALL_IDS), position: readPoint(ball.position, "A ball's position") }
  })
  const layout = { balls }
  if (!isLegalLayout(layout)) throw new BadData("The ball layout has overlapping balls or balls off the table.")
  return layout
}

export function readStrike(value: unknown): CueStrike {
  const s = readObject(value, "The spin and power")
  return {
    tipsRight: readNumber(s.tipsRight, "The spin", -MAX_TIPS, MAX_TIPS),
    tipsHigh: readNumber(s.tipsHigh, "The spin", -MAX_TIPS, MAX_TIPS),
    power: readNumber(s.power, "The power", MIN_POWER, MAX_POWER),
  }
}

/** Skip damaged entries instead of hiding every good one. They stay in storage. */
export function readable<T>(items: unknown[], read: (item: unknown) => T): T[] {
  return items.flatMap((item) => {
    try {
      return [read(item)]
    } catch (e) {
      if (!(e instanceof BadData)) throw e
      console.warn("Skipped a saved item that could not be read:", e.message)
      return []
    }
  })
}
