import type { Point } from "../table/geometry"
import { EMPTY_LAYOUT, type Layout } from "../table/layout"
import { newId } from "../table/newId"
import type { CueStrike } from "../table/strike"

/** Raise this when the saved shape changes, and teach parse.ts to read the older one. */
export const DRILL_VERSION = 1

export const DIFFICULTIES = ["beginner", "intermediate", "advanced"] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

export type DrillLine = {
  id: string
  /** Whose path this is. It decides the colour. */
  ball: "cue" | "object"
  style: "dotted" | "solid"
  /** Two or more points. Points between the ends are bends. */
  points: Point[]
  /** Round off the bends, for draw and follow curves. */
  curved: boolean
}

export type Zone = { id: string; centre: Point; radius: number }
export type TableNote = { id: string; at: Point; text: string }
export type Goal = { successes: number; tries: number }

/** Everything drawn on the table. */
export type Drawing = { layout: Layout; lines: DrillLine[]; zones: Zone[]; notes: TableNote[] }

export type Drill = {
  version: typeof DRILL_VERSION
  id: string
  name: string
  instructions: string
  difficulty: Difficulty
  tags: string[]
  drawing: Drawing
  strike: CueStrike | null
  goal: Goal
  createdAt: string
  updatedAt: string
}

export type Attempt = {
  id: string
  drillId: string
  /** ISO date and time. */
  at: string
  successes: number
  tries: number
  note: string
}

export type DrillImage = { id: string; drillId: string; addedAt: string; width: number; height: number }

export const EMPTY_DRAWING: Drawing = { layout: EMPTY_LAYOUT, lines: [], zones: [], notes: [] }

export function newDrill(from: Partial<Pick<Drill, "name" | "drawing" | "strike">> = {}): Drill {
  const now = new Date().toISOString()
  return {
    version: DRILL_VERSION,
    id: newId(),
    name: "",
    instructions: "",
    difficulty: "beginner",
    tags: [],
    drawing: EMPTY_DRAWING,
    strike: null,
    goal: { successes: 7, tries: 10 },
    createdAt: now,
    updatedAt: now,
    ...from,
  }
}

export function copyOfDrill(drill: Drill): Drill {
  const now = new Date().toISOString()
  return { ...drill, id: newId(), name: `${drill.name} (copy)`.slice(0, 120), createdAt: now, updatedAt: now }
}

export function parseTags(text: string): string[] {
  const tags = text.split(",").map((t) => t.trim().toLowerCase().slice(0, 30))
  return [...new Set(tags.filter((t) => t !== ""))].slice(0, 12)
}

export type DrillFilter = { text: string; difficulty: Difficulty | null; tag: string | null }

export function filterDrills<T extends Drill>(drills: readonly T[], { text, difficulty, tag }: DrillFilter): T[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  return drills.filter((d) => {
    const searchable = [d.name, d.instructions, ...d.tags].join(" ").toLowerCase()
    return (
      (difficulty === null || d.difficulty === difficulty) &&
      (tag === null || d.tags.includes(tag)) &&
      words.every((w) => searchable.includes(w))
    )
  })
}

export const reachedGoal = (attempt: Attempt, goal: Goal): boolean =>
  attempt.tries > 0 && attempt.successes / attempt.tries >= goal.successes / goal.tries
