import {
  BadData,
  readArray,
  readChoice,
  readDate,
  readLayout,
  readNumber,
  readObject,
  readPoint,
  readStrike,
  readText,
} from "../table/parse"
import { DIFFICULTIES, DRILL_VERSION, type Attempt, type Drawing, type Drill, type DrillImage } from "./model"

const readId = (value: unknown): string => {
  const id = readText(value, "An id", 64)
  if (!/^[\w-]+$/.test(id)) throw new BadData("An id is damaged.")
  return id
}

export function readVersion(value: unknown, newest: number): void {
  if (typeof value === "number" && value > newest) {
    throw new BadData("This was saved by a newer version of the app. Reload the app to update it, then try again.")
  }
  if (value !== newest) throw new BadData("This was not saved by this app, or it is damaged.")
}

function readDrawing(value: unknown): Drawing {
  const d = readObject(value, "The drawing")
  return {
    layout: readLayout(d.layout),
    lines: readArray(d.lines, "The lines", 100, (item) => {
      const line = readObject(item, "A line")
      const points = readArray(line.points, "A line", 200, (p) => readPoint(p, "A line"))
      if (points.length < 2) throw new BadData("A line needs at least two points.")
      return {
        id: readId(line.id),
        ball: readChoice(line.ball, "A line's ball", ["cue", "object"] as const),
        style: readChoice(line.style, "A line's style", ["dotted", "solid"] as const),
        points,
        curved: line.curved === true,
      }
    }),
    zones: readArray(d.zones, "The target zones", 50, (item) => {
      const zone = readObject(item, "A target zone")
      return {
        id: readId(zone.id),
        centre: readPoint(zone.centre, "A target zone"),
        radius: readNumber(zone.radius, "A target zone's size", 0.02, 1.5),
      }
    }),
    notes: readArray(d.notes, "The notes", 50, (item) => {
      const note = readObject(item, "A note")
      return { id: readId(note.id), at: readPoint(note.at, "A note"), text: readText(note.text, "A note", 120) }
    }),
  }
}

/** Check and read a saved drill. Add a branch here when DRILL_VERSION goes up. */
export function readDrill(value: unknown): Drill {
  const d = readObject(value, "A drill")
  readVersion(d.version, DRILL_VERSION)
  const goal = readObject(d.goal, "The goal")
  const tries = readNumber(goal.tries, "The goal", 1, 1000)
  return {
    version: DRILL_VERSION,
    id: readId(d.id),
    name: readText(d.name, "The drill's name", 120),
    instructions: readText(d.instructions, "The instructions", 5000),
    difficulty: readChoice(d.difficulty, "The difficulty", DIFFICULTIES),
    tags: readArray(d.tags, "The tags", 12, (t) => readText(t, "A tag", 30)),
    drawing: readDrawing(d.drawing),
    strike: d.strike === null || d.strike === undefined ? null : readStrike(d.strike),
    goal: { successes: readNumber(goal.successes, "The goal", 1, tries), tries },
    createdAt: readDate(d.createdAt, "The date"),
    updatedAt: readDate(d.updatedAt, "The date"),
  }
}

export function readAttempt(value: unknown): Attempt {
  const a = readObject(value, "An attempt")
  const tries = readNumber(a.tries, "The number of tries", 1, 1000)
  return {
    id: readId(a.id),
    drillId: readId(a.drillId),
    at: readDate(a.at, "The attempt's date"),
    successes: readNumber(a.successes, "The number of successes", 0, tries),
    tries,
    note: readText(a.note, "The attempt's note", 500),
  }
}

export function readImageInfo(value: unknown): DrillImage {
  const i = readObject(value, "A picture")
  return {
    id: readText(i.id, "A picture", 64),
    drillId: readText(i.drillId, "A picture", 64),
    addedAt: readDate(i.addedAt, "A picture's date"),
    width: readNumber(i.width, "A picture's size", 1, 20_000),
    height: readNumber(i.height, "A picture's size", 1, 20_000),
  }
}
