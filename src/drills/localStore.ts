import { readAll, remove, transact, write } from "../table/database"
import { readable } from "../table/parse"
import { readAttempt, readDrill, readImageInfo } from "./parse"
import type { DrillImage } from "./model"
import type { DrillStore } from "./store"

type StoredImage = DrillImage & { picture: Blob }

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
