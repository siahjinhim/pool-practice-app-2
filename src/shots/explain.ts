import type { PocketId } from "../table/geometry"
import type { ObjectBallId } from "../table/layout"
import { cueBallRails, disturbedBalls } from "./judge"
import type { HitCandidate } from "./kicks"
import type { PotCandidate } from "./potSearch"

const POCKET_NAMES: Record<PocketId, string> = {
  "top-left": "top left corner",
  "top-middle": "top side pocket",
  "top-right": "top right corner",
  "bottom-left": "bottom left corner",
  "bottom-middle": "bottom side pocket",
  "bottom-right": "bottom right corner",
}

export const pocketName = (id: PocketId): string => POCKET_NAMES[id]

function cutWords(cut: number): string {
  if (cut < 5) return "almost straight"
  if (cut < 20) return "a slight cut"
  if (cut < 40) return "a medium cut"
  if (cut < 55) return "a fairly thin cut"
  return "a thin cut"
}

const railWords = (n: number): string => (n === 1 ? "one rail" : n === 2 ? "two rails" : `${n} rails`)

/** One short sentence, built from what the simulation did. */
export function explainPot({ option, strike, simulation }: PotCandidate, target: ObjectBallId, next: ObjectBallId | null): string {
  const pot = `The ${target} is ${cutWords(option.cutDegrees)} into the ${pocketName(option.pocket)}`
  if (next === null) return `${pot}, and this is the safest way to finish.`
  const bumped = [...disturbedBalls(simulation, target)]
  if (bumped.length > 0) return `${pot}, but the balls will bump the ${bumped.join(" and ")}, so position is uncertain.`
  const rails = cueBallRails(simulation).after.length
  const spin = strike.tipsHigh >= 1 ? "follow" : strike.tipsHigh <= -1 ? "a low hit" : "a centre hit"
  const route = rails === 0 ? "without using a rail" : `off ${railWords(rails)}`
  return `${pot}, and ${spin} brings the cue ball towards the ${next} ${route}.`
}

export function explainKick({ rails, simulation }: HitCandidate, target: ObjectBallId): string {
  const bonus = simulation.pocketed.some((p) => p.ball === target) ? " and may drop it" : ""
  return `The ${target} is hidden, and this ${rails === 1 ? "one-rail" : "two-rail"} kick is the simplest legal hit found${bonus}.`
}

export function explainHit(target: ObjectBallId, drops: boolean): string {
  return drops
    ? `No good pot found on the ${target}, but this legal hit may drop it.`
    : `No good pot found on the ${target}, so this is the simplest legal hit.`
}

/** Says what is missing when the plan covers fewer balls than are left. */
export function explainPlan(targets: readonly ObjectBallId[], planned: number): string | null {
  const wanted = Math.min(2, targets.length - 1)
  if (wanted === 0) return "This is the last ball."
  if (planned === wanted) return null
  return `No clear pot on the ${targets[planned + 1]} from there.`
}
