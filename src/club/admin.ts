import type { SupabaseClient } from "@supabase/supabase-js"
import { exportDrills } from "../drills/transfer"
import { readDate, readObject, readText, readable } from "../table/parse"
import { ask } from "./ask"
import { clubStore, memberNames, readRow, type Member } from "./clubStore"

export type ClubMember = { id: string; name: string; email: string; isAdmin: boolean; joinedAt: string }

export async function listMembers(db: SupabaseClient): Promise<ClubMember[]> {
  const rows: unknown[] = await ask(db.from("members").select("*").is("removed_at", null).order("name"))
  return rows.map((row) => {
    const r = readObject(row, "A member")
    return {
      id: readText(r.user_id, "A member", 64),
      name: readText(r.name, "A name", 80),
      email: readText(r.email, "An email address", 254),
      isAdmin: r.is_admin === true,
      joinedAt: readDate(r.joined_at, "A date"),
    }
  })
}

export async function listInvites(db: SupabaseClient): Promise<string[]> {
  const rows: unknown[] = await ask(db.from("invites").select("email").order("email"))
  return rows.map((row) => readText(readObject(row, "An invite").email, "An email address", 254))
}

export const inviteMember = async (db: SupabaseClient, address: string): Promise<void> => void (await ask(db.rpc("invite_member", { address })))
export const cancelInvite = async (db: SupabaseClient, email: string): Promise<void> => void (await ask(db.from("invites").delete().eq("email", email)))
export const removeMember = async (db: SupabaseClient, person: string): Promise<void> => void (await ask(db.rpc("remove_member", { person })))

/** Every member's drills and pictures in one file. Practice history stays out. */
export async function backUpEverything(db: SupabaseClient, me: Member): Promise<{ file: Blob; drills: number }> {
  const [rows, names] = await Promise.all([ask(db.rpc("all_drills")), memberNames(db)])
  const all = readable(rows as unknown[], readRow)
  const owners = Object.fromEntries(all.map(({ drill, ownerId }) => [drill.id, names.get(ownerId) ?? "a former member"]))
  const source = { ...clubStore(db, me), listAttempts: async () => [] }
  return { file: await exportDrills(source, all.map((d) => d.drill), { owners }), drills: all.length }
}
