import type { SupabaseClient } from "@supabase/supabase-js"
import { readAttempt, readDrill, readImageInfo } from "../drills/parse"
import type { DrillStore, ListedDrill } from "../drills/store"
import { readChoice, readObject, readText, readable } from "../table/parse"
import { ask, askAll } from "./ask"

export type Member = { id: string; name: string; isAdmin: boolean }

const BUCKET = "drill-images"
const pictureName = (image: { id: string; drillId: string }): string => `${image.drillId}/${image.id}.jpg`
const rowId = (row: unknown, column: string): string => readText(readObject(row, "A saved item")[column], "An id", 64)

/** Drills kept in the club's Supabase project. The rules in supabase/migrations decide what each call may do. */
export function clubStore(db: SupabaseClient, me: Member): DrillStore {
  const listImages: DrillStore["listImages"] = async (drillId) => {
    const rows = await askAll((from, to) => db.from("drill_images").select("*").eq("drill_id", drillId).order("id").range(from, to))
    return readable(rows, (row) => {
      const r = readObject(row, "A picture")
      return readImageInfo({ id: r.id, drillId: r.drill_id, addedAt: r.added_at, width: r.width, height: r.height })
    })
  }

  return {
    async listDrills() {
      const [rows, favourites, names] = await Promise.all([
        askAll((from, to) => db.from("drills").select("id, owner_id, visibility, data").order("id").range(from, to)),
        askAll((from, to) => db.from("favourites").select("drill_id").order("drill_id").range(from, to)),
        memberNames(db),
      ])
      const starred = new Set(favourites.map((f) => rowId(f, "drill_id")))
      return readable(rows, (row): ListedDrill => {
        const { drill, ownerId, visibility } = readRow(row)
        const mine = ownerId === me.id
        return { ...drill, mine, visibility, ownerName: mine ? null : (names.get(ownerId) ?? "a former member"), favourite: starred.has(drill.id) }
      })
    },
    async saveDrill(drill) {
      await ask(db.from("drills").upsert({ id: drill.id, data: drill, updated_at: drill.updatedAt }))
    },
    async deleteDrill(id) {
      // Pictures first, because the rules find their owner through the drill.
      const names = (await listImages(id)).map(pictureName)
      if (names.length > 0) await ask(db.storage.from(BUCKET).remove(names))
      const gone = await ask(db.from("drills").delete().eq("id", id).select("id"))
      if (gone.length === 0) throw new Error("The drill could not be deleted. It may already be gone.")
    },
    async listAttempts() {
      const rows = await askAll((from, to) => db.from("attempts").select("*").order("id").range(from, to))
      return readable(rows, (row) => {
        const r = readObject(row, "An attempt")
        return readAttempt({ ...r, drillId: r.drill_id })
      })
    },
    async addAttempt({ drillId, ...attempt }) {
      await ask(db.from("attempts").insert({ ...attempt, drill_id: drillId }))
    },
    async deleteAttempt(id) {
      await ask(db.from("attempts").delete().eq("id", id))
    },
    listImages,
    async readImage(image) {
      const picture = await ask(db.storage.from(BUCKET).download(pictureName(image)))
      if (!picture) throw new Error("That picture is missing from the club's storage.")
      return picture
    },
    async addImage(image, picture) {
      const bucket = db.storage.from(BUCKET)
      await ask(bucket.upload(pictureName(image), picture, { contentType: "image/jpeg" }))
      const { id, drillId, addedAt, width, height } = image
      try {
        await ask(db.from("drill_images").insert({ id, drill_id: drillId, added_at: addedAt, width, height }))
      } catch (cause) {
        await bucket.remove([pictureName(image)])
        throw cause
      }
    },
    async deleteImage(image) {
      await ask(db.storage.from(BUCKET).remove([pictureName(image)]))
      await ask(db.from("drill_images").delete().eq("id", image.id))
    },
    sharing: {
      isAdmin: me.isAdmin,
      async setVisibility(drillId, visibility) {
        const changed = await ask(db.from("drills").update({ visibility }).eq("id", drillId).select("id"))
        if (changed.length === 0) throw new Error("Sharing could not be changed. The drill may have been deleted.")
      },
      async setFavourite(drillId, favourite) {
        const favourites = db.from("favourites")
        if (favourite) await ask(favourites.upsert({ user_id: me.id, drill_id: drillId }, { ignoreDuplicates: true }))
        else await ask(favourites.delete().eq("drill_id", drillId))
      },
    },
  }
}

export function readRow(row: unknown) {
  const r = readObject(row, "A drill")
  return {
    drill: readDrill({ ...readObject(r.data, "A drill"), id: r.id }),
    ownerId: readText(r.owner_id, "A drill's owner", 64),
    visibility: readChoice(r.visibility, "A drill's sharing", ["private", "public"] as const),
  }
}

export async function memberNames(db: SupabaseClient): Promise<Map<string, string>> {
  const rows = await ask(db.rpc("member_names"))
  return new Map((rows as unknown[]).map((row) => [rowId(row, "user_id"), readText(readObject(row, "A member").name, "A name", 80)]))
}
