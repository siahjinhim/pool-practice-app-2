import { newId } from "../table/newId"
import { BadData, readArray, readObject, readText } from "../table/parse"
import type { Attempt, Drill, DrillImage } from "./model"
import { readAttempt, readDrill, readImageInfo, readVersion } from "./parse"
import type { DrillStore } from "./store"

/** Saving drills to a file and reading them back. */
const FILE_VERSION = 1
const FILE_KIND = "pool-practice-drills"
export const LARGEST_IMPORT = 200 * 1024 * 1024

type DrillFile = { drills: Drill[]; attempts: Attempt[]; images: { info: DrillImage; picture: Blob }[] }

const toDataUrl = async (blob: Blob): Promise<string> => {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ""
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:image/jpeg;base64,${btoa(binary)}`
}

function fromDataUrl(value: unknown): Blob {
  const text = readText(value, "A picture", 30_000_000)
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(text)
  if (!match?.[1]) throw new BadData("A picture in the file is damaged.")
  try {
    return new Blob([Uint8Array.from(atob(match[1]), (c) => c.charCodeAt(0))], { type: "image/jpeg" })
  } catch {
    throw new BadData("A picture in the file is damaged.")
  }
}

/** Everything about the given drills, as a file. `extra` is kept in the file for people to read. Importing ignores it. */
export async function exportDrills(store: DrillStore, drills: readonly Drill[], extra: object = {}): Promise<Blob> {
  const ids = new Set(drills.map((d) => d.id))
  const attempts = (await store.listAttempts()).filter((a) => ids.has(a.drillId))
  // Pictures can add up to more than one string may hold, so the file is joined from pieces.
  const images: string[] = []
  for (const drill of drills) {
    for (const image of await store.listImages(drill.id)) {
      images.push(JSON.stringify({ ...image, picture: await toDataUrl(await store.readImage(image)) }))
    }
  }
  const plain = drills.map(readDrill)
  const start = JSON.stringify({ kind: FILE_KIND, version: FILE_VERSION, savedAt: new Date().toISOString(), ...extra, drills: plain, attempts })
  const pictures = images.flatMap((text, i) => (i === 0 ? [text] : [",", text]))
  return new Blob([start.slice(0, -1), ',"images":[', ...pictures, "]}"], { type: "application/json" })
}

/** Check a whole file before anything is saved, so a bad file changes nothing. */
export function readDrillFile(text: string): DrillFile {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new BadData("That file is not a drill file. Choose a .json file exported from this app.")
  }
  const file = readObject(raw, "The file")
  if (file.kind !== FILE_KIND) throw new BadData("That file was not exported from this app.")
  readVersion(file.version, FILE_VERSION)
  const drills = readArray(file.drills, "The drill list", 5000, readDrill)
  const ids = new Set(drills.map((d) => d.id))
  if (ids.size !== drills.length) throw new BadData("The file lists the same drill twice.")
  return {
    drills,
    attempts: readArray(file.attempts, "The attempt list", 100_000, readAttempt).filter((a) => ids.has(a.drillId)),
    images: readArray(file.images, "The picture list", 5000, (item) => ({
      info: readImageInfo(item),
      picture: fromDataUrl(readObject(item, "A picture").picture),
    })).filter((i) => ids.has(i.info.drillId)),
  }
}

export type ImportResult = { added: number; alreadyHere: number }

/** The same edit of the same drill, whatever its id. */
const editKey = (d: Drill): string => `${d.createdAt} ${d.updatedAt}`

/**
 * Add drills from a file. An unchanged drill that is already here is skipped,
 * so importing a file twice is safe. A drill that has changed since is added
 * as a separate copy, and nothing is overwritten.
 */
export async function importDrills(store: DrillStore, file: DrillFile): Promise<ImportResult> {
  const here = (await store.listDrills()).filter((d) => d.mine)
  const edits = new Set(here.map(editKey))
  const ids = new Set(here.map((d) => d.id))
  const result: ImportResult = { added: 0, alreadyHere: 0 }
  for (const drill of file.drills) {
    if (edits.has(editKey(drill))) {
      result.alreadyHere++
      continue
    }
    const changed = ids.has(drill.id)
    // In the club, another member may already hold this id, so always take a new one.
    const freshIds = changed || store.sharing !== null
    const name = changed ? `${drill.name.slice(0, 109)} (imported)` : drill.name
    await addWithHistory(store, { ...drill, id: freshIds ? newId() : drill.id, name }, {
      attempts: file.attempts.filter((a) => a.drillId === drill.id),
      images: file.images.filter((i) => i.info.drillId === drill.id),
      freshIds,
    })
    result.added++
  }
  return result
}

async function addWithHistory(
  store: DrillStore,
  drill: Drill,
  { attempts, images, freshIds }: Omit<DrillFile, "drills"> & { freshIds: boolean },
): Promise<void> {
  const id = (old: string): string => (freshIds ? newId() : old)
  await store.saveDrill(drill)
  try {
    for (const a of attempts) await store.addAttempt({ ...a, id: id(a.id), drillId: drill.id })
    for (const i of images) await store.addImage({ ...i.info, id: id(i.info.id), drillId: drill.id }, i.picture)
  } catch (cause) {
    // Half a drill would be skipped as "already here" next time, so take it out again.
    await store.deleteDrill(drill.id).catch(() => undefined)
    throw cause
  }
}

/** Give a copied drill its own copies of the pictures. */
export async function copyPictures(store: DrillStore, fromDrill: string, toDrill: string): Promise<void> {
  for (const image of await store.listImages(fromDrill)) {
    await store.addImage({ ...image, id: newId(), drillId: toDrill }, await store.readImage(image))
  }
}
