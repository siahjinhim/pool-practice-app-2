import "fake-indexeddb/auto"
import { beforeEach, describe, expect, it } from "vitest"
import { addLine, addNote, addZone, dragHandle, handles, pick, removeSelected } from "../../src/drills/drawing"
import { localStore } from "../../src/drills/localStore"
import { copyOfDrill, EMPTY_DRAWING, filterDrills, newDrill, parseTags, reachedGoal, type Drill } from "../../src/drills/model"
import { readDrill } from "../../src/drills/parse"
import { addStarterDrills, starterDrills } from "../../src/drills/starters"
import type { DrillStore } from "../../src/drills/store"
import { exportDrills, importDrills, readDrillFile } from "../../src/drills/transfer"
import { simulate } from "../../src/physics/simulate"
import { distance, POCKETS } from "../../src/table/geometry"
import { ballPosition } from "../../src/table/layout"
import { newId } from "../../src/table/newId"
import { isLegalLayout } from "../../src/table/layout"
import { transact } from "../../src/table/database"
import { layout } from "../support/shots"

const drill = (name: string, more: Partial<Drill> = {}): Drill => ({
  ...newDrill({ name, drawing: { ...EMPTY_DRAWING, layout: layout({ cue: [0, 0], 1: [0.5, 0.1] }) } }),
  ...more,
})
const picture = new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0, 1, 2, 0xff, 0xd9])], { type: "image/jpeg" })

async function addFullDrill(store: DrillStore, name: string): Promise<Drill> {
  const made = drill(name)
  await store.saveDrill(made)
  await store.addAttempt({ id: newId(), drillId: made.id, at: new Date().toISOString(), successes: 7, tries: 10, note: "ok" })
  await store.addImage({ id: newId(), drillId: made.id, addedAt: new Date().toISOString(), width: 10, height: 20 }, picture)
  return made
}

beforeEach(async () => {
  await transact(["drills", "attempts", "images", "layouts"], "readwrite", (store) => {
    for (const name of ["drills", "attempts", "images", "layouts"] as const) store(name).clear()
    return undefined
  })
})

describe("drills on this device", () => {
  it("keep their attempts and pictures, and take them along when deleted", async () => {
    const [kept, gone] = [await addFullDrill(localStore, "Kept"), await addFullDrill(localStore, "Gone")]
    await localStore.deleteDrill(gone.id)
    expect((await localStore.listDrills()).map((d) => d.name)).toEqual(["Kept"])
    expect((await localStore.listAttempts()).map((a) => a.drillId)).toEqual([kept.id])
    expect(await localStore.listImages(gone.id)).toEqual([])
    const [image] = await localStore.listImages(kept.id)
    if (!image) throw new Error("The picture is gone")
    expect((await localStore.readImage(image)).size).toBe(picture.size)
  })

  it("are found by words, difficulty and tag", () => {
    const all = [
      drill("Stop shot", { tags: ["stop"], instructions: "Cue ball stays" }),
      drill("Long draw", { tags: ["draw"], difficulty: "advanced" }),
    ]
    const names = (text: string, difficulty: Drill["difficulty"] | null = null, tag: string | null = null): string[] =>
      filterDrills(all, { text, difficulty, tag }).map((d) => d.name)
    expect(names("")).toHaveLength(2)
    expect(names("stays STOP")).toEqual(["Stop shot"])
    expect(names("", "advanced")).toEqual(["Long draw"])
    expect(names("", null, "stop")).toEqual(["Stop shot"])
    expect(names("stop", "advanced")).toEqual([])
    expect(parseTags(" Draw, position,,draw ")).toEqual(["draw", "position"])
  })

  it("count a goal as a share of the tries", () => {
    const attempt = (successes: number, tries: number) => ({ id: "a", drillId: "d", at: "", successes, tries, note: "" })
    expect(reachedGoal(attempt(7, 10), { successes: 7, tries: 10 })).toBe(true)
    expect(reachedGoal(attempt(14, 20), { successes: 7, tries: 10 })).toBe(true)
    expect(reachedGoal(attempt(13, 20), { successes: 7, tries: 10 })).toBe(false)
  })

  it("refuse damaged data and data from a newer app", () => {
    const good = JSON.parse(JSON.stringify(drill("Good")))
    expect(readDrill(good)).toEqual(good)
    expect(() => readDrill({ ...good, version: 2 })).toThrow(/newer version/)
    expect(() => readDrill({ ...good, goal: { successes: 11, tries: 10 } })).toThrow(/goal/)
    expect(() => readDrill({ ...good, id: "<b>" })).toThrow(/id/)
    expect(() => readDrill({ ...good, difficulty: "impossible" })).toThrow()
    expect(() => readDrill(null)).toThrow()
  })
})

describe("export and import", () => {
  const roundTrip = async (): Promise<string> => (await exportDrills(localStore, await localStore.listDrills())).text()

  it("brings back drills, attempts and pictures on an empty device", async () => {
    const before = await addFullDrill(localStore, "Travels")
    const text = await roundTrip()
    await localStore.deleteDrill(before.id)
    expect(await importDrills(localStore, readDrillFile(text))).toEqual({ added: 1, alreadyHere: 0 })
    expect((await localStore.listDrills()).map(readDrill)).toEqual([before])
    expect(await localStore.listAttempts()).toHaveLength(1)
    expect(await localStore.listImages(before.id)).toHaveLength(1)
  })

  it("is safe to repeat, and keeps both versions of a drill that changed", async () => {
    const made = await addFullDrill(localStore, "Mine")
    const text = await roundTrip()
    expect(await importDrills(localStore, readDrillFile(text))).toEqual({ added: 0, alreadyHere: 1 })
    await localStore.saveDrill({ ...made, name: "Mine, improved", updatedAt: new Date(Date.now() + 5000).toISOString() })
    expect(await importDrills(localStore, readDrillFile(text))).toEqual({ added: 1, alreadyHere: 0 })
    expect((await localStore.listDrills()).map((d) => d.name).sort()).toEqual(["Mine (imported)", "Mine, improved"])
    expect(await importDrills(localStore, readDrillFile(text))).toEqual({ added: 0, alreadyHere: 1 })
  })

  it("leaves nothing half done when a picture cannot be saved", async () => {
    const before = await addFullDrill(localStore, "Unlucky")
    const file = readDrillFile(await roundTrip())
    await localStore.deleteDrill(before.id)
    const full: DrillStore = { ...localStore, addImage: () => Promise.reject(new Error("Full")) }
    await expect(importDrills(full, file)).rejects.toThrow("Full")
    expect(await localStore.listDrills()).toEqual([])
    expect(await localStore.listAttempts()).toEqual([])
    expect(await importDrills(localStore, file)).toEqual({ added: 1, alreadyHere: 0 })
  })

  it("changes nothing when the file is bad", async () => {
    await addFullDrill(localStore, "Safe")
    const good = JSON.parse(await roundTrip())
    const bad = [
      "", "[]", "null", "{}", "{", JSON.stringify({ ...good, kind: "other" }), JSON.stringify({ ...good, version: 2 }),
      JSON.stringify({ ...good, drills: [...good.drills, ...good.drills] }), JSON.stringify({ ...good, drills: 5 }),
      JSON.stringify({ ...good, images: [{ ...good.images[0], picture: "data:text/html;base64,PGI+" }] }),
      JSON.stringify({ ...good, attempts: [{ ...good.attempts[0], successes: 50 }] }),
    ]
    for (const text of bad) expect(() => readDrillFile(text), text.slice(0, 60)).toThrow()
    expect(await localStore.listDrills()).toHaveLength(1)
  })
})

describe("drawing tools", () => {
  it("add, pick, drag, bend and remove", () => {
    const line = addLine(EMPTY_DRAWING, "cue", [{ x: 0, y: 0 }, { x: 1, y: 0 }])
    expect(pick(line.drawing, { x: 0.5, y: 0.03 }, 0.07)).toEqual(line.added)
    expect(pick(line.drawing, { x: 0.5, y: 0.3 }, 0.07)).toBeNull()
    const bend = handles(line.drawing, line.added).find((h) => h.kind === "bend")
    if (!bend) throw new Error("No bend handle")
    const bent = dragHandle(line.drawing, line.added, bend, { x: 0.5, y: 0.2 })
    expect(bent.lines[0]?.points).toEqual([{ x: 0, y: 0 }, { x: 0.5, y: 0.2 }, { x: 1, y: 0 }])
    const zone = addZone(bent, { x: -0.5, y: 0 })
    const bigger = dragHandle(zone.drawing, zone.added, { kind: "edge", at: { x: 0, y: 0 } }, { x: -0.5, y: 0.3 })
    expect(bigger.zones[0]?.radius).toBeCloseTo(0.3)
    const note = addNote(bigger, { x: -0.5, y: 0 })
    expect(pick(note.drawing, { x: -0.5, y: 0 }, 0.07)).toEqual(note.added)
    expect(removeSelected(note.drawing, note.added).notes).toEqual([])
  })
})

describe("starter drills", () => {
  it("cover what the brief asks for, with legal layouts", () => {
    const all = starterDrills()
    expect(all.length).toBeGreaterThanOrEqual(10)
    for (const tag of ["stop", "follow", "draw", "one rail", "run-out"]) expect(all.some((d) => d.tags.includes(tag)), tag).toBe(true)
    for (const d of all) {
      expect(isLegalLayout(d.drawing.layout)).toBe(true)
      expect(d.strike).not.toBeNull()
      expect(d.drawing.zones.length + Number(d.tags.includes("run-out"))).toBeGreaterThan(0)
    }
  })

  it.each(starterDrills().map((d) => [d.name, d] as const))("%s works as drawn when the first shot is simulated", (_name, d) => {
    const [object, cue] = [d.drawing.lines.find((l) => l.ball === "object"), d.drawing.lines.find((l) => l.ball === "cue")]
    const [start, next] = [object?.points[0], object?.points.at(-1)]
    const aim = cue?.points
    if (!d.strike || !start || !next || !aim?.[0] || !aim[1]) throw new Error("Something is not drawn")
    const pocket = POCKETS.find((p) => distance(p.hole.centre, next) < 0.1)
    expect(pocket).toBeDefined()
    // The drawn aim is rounded, so try tiny changes round it.
    const angle = Math.atan2(aim[1].y - aim[0].y, aim[1].x - aim[0].x)
    const shots = [0, 1, -1, 2, -2, 3, -3, 4, -4].map((n) => simulate(d.drawing.layout, d.strike ?? { power: 1, tipsHigh: 0, tipsRight: 0 }, angle + n * 0.001))
    const good = shots.find((s) => {
      const stop = ballPosition(s.finalLayout, "cue")
      const zone = d.drawing.zones[0]
      return s.pocketed.length === 1 && s.pocketed[0]?.ball === 1 && s.pocketed[0].pocket === pocket?.id && stop && zone && distance(stop, zone.centre) < zone.radius
    })
    expect(good).toBeDefined()
  })

  it("are added once", async () => {
    expect(await addStarterDrills(localStore)).toBe(starterDrills().length)
    expect(await addStarterDrills(localStore)).toBe(0)
  })

  it("copy under a new id", () => {
    const [first] = starterDrills()
    if (!first) throw new Error("No starter drills")
    const copy = copyOfDrill(first)
    expect(copy.id).not.toBe(first.id)
    expect(copy.name).toBe(`${first.name} (copy)`)
  })
})
