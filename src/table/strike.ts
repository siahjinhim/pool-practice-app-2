/**
 * How the cue ball is struck. Negative tips mean left or low.
 * Three tips is the furthest safe contact point from the centre of the ball.
 */
export type CueStrike = { tipsRight: number; tipsHigh: number; power: number }

export const MAX_TIPS = 3
export const MIN_POWER = 1
export const MAX_POWER = 10

export const CENTRE_STRIKE: CueStrike = { tipsRight: 0, tipsHigh: 0, power: 4 }

const POWER_WORDS = [
  "barely rolling",
  "very soft",
  "soft",
  "soft",
  "medium soft",
  "medium",
  "firm",
  "hard",
  "very hard",
  "break speed",
] as const

export function describePower(power: number): string {
  const word = POWER_WORDS[Math.min(MAX_POWER, Math.max(MIN_POWER, Math.round(power))) - 1]
  return `${formatHalf(power)}/10, ${word}`
}

function formatHalf(value: number): string {
  const rounded = Math.round(value * 2) / 2
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1)
}

const TIP_WORDS: Record<number, string> = {
  0.5: "half a tip",
  1: "one tip",
  1.5: "one and a half tips",
  2: "two tips",
  2.5: "two and a half tips",
  3: "three tips",
}

/** For example "one tip low, half a tip left", or "centre ball". */
export function describeSpin(strike: Pick<CueStrike, "tipsRight" | "tipsHigh">): string {
  const part = (tips: number, positive: string, negative: string): string | null => {
    const size = Math.min(MAX_TIPS, Math.round(Math.abs(tips) * 2) / 2)
    const words = TIP_WORDS[size]
    return words ? `${words} ${tips > 0 ? positive : negative}` : null
  }
  const parts = [part(strike.tipsHigh, "high", "low"), part(strike.tipsRight, "right", "left")]
  const text = parts.filter((p) => p !== null).join(", ")
  return text === "" ? "centre ball" : text
}

/** Pull a contact point back inside the safe circle, keeping its direction. */
export function clampTips(tipsRight: number, tipsHigh: number): { tipsRight: number; tipsHigh: number } {
  const size = Math.hypot(tipsRight, tipsHigh)
  if (size <= MAX_TIPS) return { tipsRight, tipsHigh }
  const scale = MAX_TIPS / size
  return { tipsRight: tipsRight * scale, tipsHigh: tipsHigh * scale }
}
