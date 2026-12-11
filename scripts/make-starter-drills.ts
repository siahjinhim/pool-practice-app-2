/** Works out the starter drills with the physics engine. Run with: npx tsx scripts/make-starter-drills.ts */
import { writeFileSync } from "node:fs"
import { DRILL_VERSION, type Difficulty, type Drawing, type Drill, type DrillLine } from "../src/drills/model"
import { readDrill } from "../src/drills/parse"
import type { PathPoint, Simulation } from "../src/physics/simulate"
import { cueBallRails } from "../src/shots/judge"
import { searchPots, type PotCandidate } from "../src/shots/potSearch"
import { recommend } from "../src/shots/recommend"
import { distance, distanceToSegment, type PocketId, type Point } from "../src/table/geometry"
import { ballPosition, objectBalls, type BallId, type Layout } from "../src/table/layout"
import type { CueStrike } from "../src/table/strike"

const layout = (balls: Partial<Record<BallId, readonly [number, number]>>): Layout => ({
  balls: Object.entries(balls).map(([id, [x, y]]) => ({
    id: id === "cue" ? "cue" : (Number(id) as BallId),
    position: { x, y },
  })),
})

const tidy = ({ x, y }: Point): Point => ({ x: Math.round(x * 1000) / 1000, y: Math.round(y * 1000) / 1000 })

/** Keep only the points a path needs to stay within 6 mm of the simulated one. */
function simplify(path: readonly Point[]): Point[] {
  const first = path[0]
  const last = path.at(-1)
  if (!first || !last || path.length < 3) return [...path]
  let worst = 0
  let at = 0
  path.forEach((p, i) => {
    const gap = distanceToSegment(p, first, last)
    if (gap > worst) [worst, at] = [gap, i]
  })
  if (worst < 0.006) return [first, last]
  return [...simplify(path.slice(0, at + 1)).slice(0, -1), ...simplify(path.slice(at))]
}

let ids = 0
const id = (): string => `starter-${++ids}`

function linesFor(shot: Simulation, target: BallId): DrillLine[] {
  const line = (ball: DrillLine["ball"], path: PathPoint[] = []): DrillLine[] => {
    const points = simplify(path).map(tidy)
    return points.length < 2 ? [] : [{ id: id(), ball, style: ball === "cue" ? "dotted" : "solid", points, curved: false }]
  }
  return [...line("object", shot.paths[target]), ...line("cue", shot.paths.cue)]
}

const zoneAt = (p: Point, radius: number): Drawing["zones"][number] => ({ id: id(), centre: tidy(p), radius })

/** The simplest strike that pots the 1 in the chosen pocket and leaves the cue ball near the target. */
function solve(table: Layout, pocket: PocketId, aimFor: Point, rails: number, strikes: CueStrike[]): PotCandidate {
  const options = searchPots(table, { target: 1, next: null, after: null }, { pockets: 6, strikes })
    .filter((c) => c.option.pocket === pocket && cueBallRails(c.simulation).after.length === rails)
    .map((c) => ({ c, miss: distance(ballPosition(c.simulation.finalLayout, "cue") ?? { x: 9, y: 9 }, aimFor) }))
    .sort((a, b) => a.miss - b.miss)
  const best = options[0]
  if (!best || best.miss > 0.12) {
    const seen = options.map(({ c }) => {
      const stop = ballPosition(c.simulation.finalLayout, "cue")
      return `power ${c.strike.power}, ${c.strike.tipsHigh} high, stops ${stop?.x.toFixed(2)}, ${stop?.y.toFixed(2)}`
    })
    throw new Error(`No strike lands near ${aimFor.x}, ${aimFor.y}. Found:\n${seen.join("\n")}`)
  }
  return best.c
}

const grid = (powers: number[], highs: number[], rights = [0]): CueStrike[] =>
  powers.flatMap((power) => highs.flatMap((tipsHigh) => rights.map((tipsRight) => ({ power, tipsHigh, tipsRight }))))

type Words = { name: string; instructions: string; difficulty: Difficulty; tags: string[]; goal: Drill["goal"] }

const drills: Drill[] = []
function add(words: Words, drawing: Drawing, strike: CueStrike | null): void {
  const at = "2026-01-01T00:00:00.000Z"
  const suffix = String(drills.length + 1).padStart(12, "0")
  const drill: Drill = {
    version: DRILL_VERSION,
    id: `00000000-0000-4000-8000-${suffix}`,
    ...words,
    drawing,
    strike,
    createdAt: at,
    updatedAt: at,
  }
  drills.push(readDrill(JSON.parse(JSON.stringify(drill))))
}

function oneShot(
  words: Words,
  setup: { table: Layout; pocket: PocketId; aimFor: Point; rails?: number; strikes: CueStrike[]; zone?: number },
): void {
  const shot = solve(setup.table, setup.pocket, setup.aimFor, setup.rails ?? 0, setup.strikes)
  const stop = ballPosition(shot.simulation.finalLayout, "cue") ?? setup.aimFor
  console.log(words.name, "|", shot.strike, "| stops", stop.x.toFixed(2), stop.y.toFixed(2))
  add(
    words,
    { layout: setup.table, lines: linesFor(shot.simulation, 1), zones: [zoneAt(stop, setup.zone ?? 0.1)], notes: [] },
    shot.strike,
  )
}

/** A short run-out, using the shot helper's own choice for each ball. */
function runOut(words: Words, table: Layout): void {
  const drawing: Drawing = { layout: table, lines: [], zones: [], notes: [] }
  let current = table
  let first: CueStrike | null = null
  while (objectBalls(current).length > 0) {
    const advice = recommend(current)
    if (advice.kind === "none" || advice.suggestion.kind !== "pot") throw new Error(`${words.name} does not run out`)
    const { simulation, target, strike } = advice.suggestion
    first ??= strike
    drawing.lines.push(...linesFor(simulation, target))
    const stop = ballPosition(simulation.finalLayout, "cue")
    if (stop && simulation.finalLayout.balls.length > 1) drawing.zones.push(zoneAt(stop, 0.12))
    console.log(words.name, "|", target, strike)
    current = simulation.finalLayout
  }
  add(words, drawing, first)
}

oneShot(
  {
    name: "Short stop shot",
    instructions:
      "Pot the 1 in the corner and stop the cue ball dead where it hit.\n\nThe cue ball must slide, not roll, when it reaches the 1. Hit a little below centre. If it creeps forward, hit lower or a touch firmer. If it comes back, hit a little higher.",
    difficulty: "beginner",
    tags: ["stop", "cue ball control"],
    goal: { successes: 7, tries: 10 },
  },
  { table: layout({ cue: [0.4, -0.13], 1: [0.78, 0.2] }), pocket: "top-right", aimFor: { x: 0.737, y: 0.162 }, strikes: grid([6, 6.5], [-1.5, -1, -0.5, 0]), zone: 0.07 },
)
oneShot(
  {
    name: "Long stop shot",
    instructions:
      "The same stop shot from further away. Over this distance the cue ball loses its back spin and starts to roll, so it needs a lower and firmer hit than the short one.\n\nKeep your cue as level as you can and stay down until the 1 drops.",
    difficulty: "intermediate",
    tags: ["stop", "cue ball control", "long shot"],
    goal: { successes: 6, tries: 10 },
  },
  { table: layout({ cue: [-0.35, -0.55], 1: [0.5, 0.05] }), pocket: "top-right", aimFor: { x: 0.453, y: 0.017 }, strikes: grid([6.5, 7, 7.5], [-2.5, -2, -1.5]), zone: 0.08 },
)
oneShot(
  {
    name: "Follow to the line",
    instructions:
      "Pot the 1 and roll the cue ball forward into the zone.\n\nHit above centre and let the cue ball roll. Use speed, not more spin, to change how far it goes.",
    difficulty: "beginner",
    tags: ["follow", "cue ball control"],
    goal: { successes: 7, tries: 10 },
  },
  { table: layout({ cue: [-0.3, -0.35], 1: [0.1, -0.1] }), pocket: "top-right", aimFor: { x: 0.45, y: 0.1 }, strikes: grid([3, 4, 5], [1, 1.5, 2]), zone: 0.1 },
)
oneShot(
  {
    name: "Side pocket follow",
    instructions:
      "Pot the 1 in the side pocket with a slight cut and send the cue ball forward and across into the zone.\n\nWatch the cue ball bend forward after contact. That bend is the follow taking hold.",
    difficulty: "intermediate",
    tags: ["follow", "side pocket"],
    goal: { successes: 6, tries: 10 },
  },
  { table: layout({ cue: [-0.55, -0.3], 1: [-0.16, 0.18] }), pocket: "top-middle", aimFor: { x: 0.61, y: 0.34 }, strikes: grid([3], [1, 1.5, 2]), zone: 0.11 },
)
oneShot(
  {
    name: "Short draw",
    instructions:
      "Pot the 1 and draw the cue ball back into the zone.\n\nHit low with a smooth stroke and a full follow-through. Do not jab. Start with the balls this close, because back spin wears off with distance.",
    difficulty: "beginner",
    tags: ["draw", "cue ball control"],
    goal: { successes: 6, tries: 10 },
  },
  { table: layout({ cue: [0.55, -0.02], 1: [0.82, 0.22] }), pocket: "top-right", aimFor: { x: 0.5, y: -0.05 }, strikes: grid([5, 5.5, 6, 6.5], [-3, -2.5, -2]), zone: 0.12 },
)
oneShot(
  {
    name: "Draw back to the middle",
    instructions:
      "Pot the 1 and bring the cue ball back past where it started, towards the middle of the table.\n\nThis needs a low hit and a firm, loose stroke. If the 1 starts to miss, slow down and build the distance up over several sessions.",
    difficulty: "advanced",
    tags: ["draw", "cue ball control"],
    goal: { successes: 5, tries: 10 },
  },
  { table: layout({ cue: [0.45, -0.1], 1: [0.82, 0.22] }), pocket: "top-right", aimFor: { x: 0.21, y: -0.44 }, strikes: grid([6, 6.5, 7, 7.5], [-3, -2.5, -2]), zone: 0.16 },
)
oneShot(
  {
    name: "One rail and back out",
    instructions:
      "Pot the 1, let the cue ball hit the end rail once and finish in the zone.\n\nUse a natural rolling hit with no side spin. The cut angle does the work, so think about speed first.",
    difficulty: "beginner",
    tags: ["position", "one rail"],
    goal: { successes: 6, tries: 10 },
  },
  { table: layout({ cue: [0.35, 0.1], 1: [0.85, 0.25] }), pocket: "top-right", aimFor: { x: 0.45, y: -0.3 }, rails: 1, strikes: grid([4, 4.5, 5], [1]), zone: 0.14 },
)
oneShot(
  {
    name: "Two rails to the middle",
    instructions:
      "Pot the 1 in the corner and send the cue ball off the end rail and the long rail, back to the middle of the table.\n\nThis is one of the most useful routes in 9-ball. Hit slightly above centre and let the rails bring the cue ball back. Change only the speed until it stops in the zone.",
    difficulty: "intermediate",
    tags: ["position", "two rails"],
    goal: { successes: 6, tries: 10 },
  },
  { table: layout({ cue: [0, -0.1], 1: [-0.6, -0.05] }), pocket: "bottom-left", aimFor: { x: 0.12, y: -0.04 }, rails: 2, strikes: grid([4.5, 5], [0.5]), zone: 0.16 },
)
runOut(
  {
    name: "Three-ball run-out, short routes",
    instructions:
      "Pot the 1, 2 and 3 in order without missing. Start with the cue ball where shown.\n\nThe zones show where the cue ball should stop after the first two shots. If you land outside a zone, play the best shot you have and keep going. The spin and power are for the first shot.",
    difficulty: "beginner",
    tags: ["run-out", "position"],
    goal: { successes: 5, tries: 10 },
  },
  layout({ cue: [0.25, -0.05], 1: [0.75, 0.25], 2: [0.85, -0.3], 3: [0.3, -0.38] }),
)
runOut(
  {
    name: "Three-ball run-out, full table",
    instructions:
      "Pot the 1, 2 and 3 in order. Work from one end of the table to the other, with a soft first shot that rolls the cue ball to the middle.\n\nPlan all three shots before you bend down. The spin and power are for the first shot.",
    difficulty: "intermediate",
    tags: ["run-out", "position"],
    goal: { successes: 4, tries: 10 },
  },
  layout({ cue: [0.8, -0.25], 1: [0.6, -0.1], 2: [-0.1, 0.35], 3: [-1, -0.15] }),
)

writeFileSync("src/drills/starterDrills.json", `${JSON.stringify(drills, null, 1)}\n`)
console.log(`Wrote ${drills.length} drills`)
