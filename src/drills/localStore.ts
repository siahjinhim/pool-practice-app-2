import { BadData, readDate, readNumber, readObject, readText } from "../table/parse"
import { readAll, remove, transact, write } from "../table/database"
import { readAttempt, readDrill } from "./parse"
import type { DrillImage } from "./model"
import type { DrillStore } from "./store"

type StoredImage = DrillImage & { picture: Blob }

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

/** Skip damaged entries instead of hiding every good one. They stay in storage. */
function readable<T>(items: unknown[], read: (item: unknown) => T): T[] {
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

/** Drills kept on this device only. */
export const localStore: DrillStore = {
  async listDrills() {
    const drills = readable(await readAll("drills"), readDrill)
    return drills.map((d) => ({ ...d, mine: true, visibility: "private", ownerName: null, favourite: false }))
  },
  saveDrill: (drill) => write("drills", drill),
  async deleteDrill(id) {
    const attempts = readable(await readAll("attempts"), readAttempt).filter((a) => a.drillId === id)
    const images = await localStore.listImages(id)
    await transact(["drills", "attempts", "images"], "readwrite", (store) => {
      for (const a of attempts) store("attempts").delete(a.id)
      for (const i of images) store("images").delete(i.id)
      store("drills").delete(id)
      return undefined
    })
  },
  listAttempts: async () => readable(await readAll("attempts"), readAttempt),
  addAttempt: (attempt) => write("attempts", attempt),
  deleteAttempt: (id) => remove("attempts", id),
  async listImages(drillId) {
    return readable(await readAll("images"), readImageInfo).filter((i) => i.drillId === drillId)
  },
  async readImage({ id }) {
    const stored = await transact<StoredImage | undefined>(["images"], "readonly", (s) => s("images").get(id))
    if (!stored) throw new Error("That picture is no longer on this device.")
    return stored.picture
  },
  addImage: (image, picture) => write("images", { ...image, picture } satisfies StoredImage),
  deleteImage: ({ id }) => remove("images", id),
  sharing: null,
}
