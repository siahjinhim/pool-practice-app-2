import type { CueStrike } from "../table/strike"
import { clampTips } from "../table/strike"

/** Small human errors in speed, spin and aim, used to see how a shot really behaves. */
type HumanError = { power: number; right: number; high: number; aimDegrees: number }

/** Each error is paired with its mirror image, so a mirrored table gets mirrored advice. */
const bothWays = (e: HumanError): HumanError[] => [e, { ...e, right: -e.right, aimDegrees: -e.aimDegrees }]
const straight = (power: number, high: number): HumanError => ({ power, right: 0, high, aimDegrees: 0 })

/** A fixed set, so that the same layout always gives the same advice. The first 8 are a balanced set by themselves. */
const HUMAN_ERRORS: readonly HumanError[] = [
  straight(0.35, 0),
  straight(-0.35, 0),
  ...bothWays({ power: 0.1, right: 0.2, high: 0.35, aimDegrees: 0.06 }),
  ...bothWays({ power: -0.1, right: 0.2, high: -0.35, aimDegrees: -0.06 }),
  ...bothWays({ power: 0.2, right: 0, high: 0, aimDegrees: 0.12 }),
  straight(0.3, -0.35),
  straight(-0.3, 0.35),
  ...bothWays({ power: 0.4, right: 0.25, high: 0.2, aimDegrees: 0 }),
  ...bothWays({ power: -0.4, right: 0.25, high: -0.2, aimDegrees: 0.05 }),
  ...bothWays({ power: -0.2, right: 0.15, high: 0.1, aimDegrees: 0.1 }),
]

export function withHumanErrors(
  strike: CueStrike,
  aimAngle: number,
  count = HUMAN_ERRORS.length,
): { strike: CueStrike; aimAngle: number }[] {
  return HUMAN_ERRORS.slice(0, count).map((e) => ({
    strike: {
      power: Math.max(1, strike.power + e.power),
      ...clampTips(strike.tipsRight + e.right, strike.tipsHigh + e.high),
    },
    aimAngle: aimAngle + (e.aimDegrees * Math.PI) / 180,
  }))
}
