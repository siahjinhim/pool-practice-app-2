import { pocketName } from "../table/pocketNames"
import { objectBalls, type ObjectBallId } from "../table/layout"
import type { Orientation } from "../table/svg"
import { cueBallRails, disturbedBalls, wasPocketed } from "./judge"
import type { PotSuggestion, Suggestion } from "./suggestion"

function cutWords(cut: number): string {
  if (cut < 5) return "almost straight"
  if (cut < 20) return "a slight cut"
  if (cut < 40) return "a medium cut"
  if (cut < 55) return "a fairly thin cut"
  return "a thin cut"
}

function spinWords(tipsHigh: number): string {
  if (tipsHigh >= 1) return "follow"
  if (tipsHigh <= -1) return "a low hit"
  return tipsHigh === 0 ? "a centre hit" : "an almost central hit"
}

const railWords = (n: number): string => (n === 1 ? "one rail" : n === 2 ? "two rails" : `${n} rails`)

/** One short sentence, built from what the simulation did. */
export function explain(shot: Suggestion, orientation: Orientation = "landscape"): string {
  const { target } = shot
  if (shot.kind === "pot") return explainPot(shot, orientation)
  const drops = wasPocketed(shot.simulation, target)
  if (shot.kind === "kick") {
    const rails = shot.railsBeforeContact === 1 ? "one-rail" : "two-rail"
    return `The ${target} is hidden, and this ${rails} kick is the simplest legal hit found${drops ? " and may drop it" : ""}.`
  }
  return drops
    ? `No good pot found on the ${target}, but this legal hit may drop it.`
    : `No good pot found on the ${target}, so this is the simplest legal hit.`
}

function explainPot({ layout, target, pocket, cutDegrees, strike, simulation }: PotSuggestion, orientation: Orientation): string {
  const next = objectBalls(layout)[1]?.id
  const pot = `The ${target} is ${cutWords(cutDegrees)} into the ${pocketName(pocket, orientation)}`
  if (next === undefined) return `${pot}, and this is the safest way to finish.`
  const bumped = [...disturbedBalls(simulation, target)]
  if (bumped.length > 0) return `${pot}, but the balls will bump the ${bumped.join(" and ")}, so position is uncertain.`
  const rails = cueBallRails(simulation).after.length
  const spin = spinWords(strike.tipsHigh)
  const route = rails === 0 ? "without using a rail" : `off ${railWords(rails)}`
  return `${pot}, and ${spin} brings the cue ball towards the ${next} ${route}.`
}

/** Says what is missing when the plan covers fewer balls than are left. */
export function explainPlan(targets: readonly ObjectBallId[], planned: number): string | null {
  const wanted = Math.min(2, targets.length - 1)
  if (wanted === 0) return "This is the last ball."
  if (planned === wanted) return null
  return `No clear pot on the ${targets[planned + 1]} from there.`
}
