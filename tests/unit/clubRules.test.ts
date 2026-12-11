import { beforeEach, describe, expect, it } from "vitest"
import { newId } from "../../src/table/newId"
import { openClubDatabase, type ClubDatabase, type Person } from "../support/clubDatabase"

const person = (name: string): Person => ({ id: newId(), name, email: `${name.toLowerCase()}@example.com` })
const admin = person("Ada")
const ben = person("Ben")
const cat = person("Cat")
const outsider = person("Olga")

let club: ClubDatabase

/** Rows a person gets back, or the error text. */
async function run(who: Person | null, sql: string, values: unknown[] = []): Promise<Record<string, unknown>[]> {
  return (await club.as(who, (tx) => tx.query<Record<string, unknown>>(sql, values))).rows
}
const join = async (who: Person): Promise<unknown> => (await run(who, "select public.join_club() as me"))[0]?.me

async function addDrill(who: Person, visibility = "private"): Promise<string> {
  const id = newId()
  await run(who, "insert into drills (id, data) values ($1, $2)", [id, JSON.stringify({ name: `${who.name}'s drill` })])
  if (visibility === "public") await run(who, "update drills set visibility = 'public' where id = $1", [id])
  return id
}
async function addPicture(who: Person, drill: string): Promise<string> {
  const id = newId()
  await run(who, "insert into drill_images (id, drill_id, width, height) values ($1, $2, 10, 10)", [id, drill])
  await run(who, "insert into storage.objects (bucket_id, name) values ('drill-images', $1)", [`${drill}/${id}.jpg`])
  return id
}

beforeEach(async () => {
  club = await openClubDatabase()
  for (const p of [admin, ben, cat, outsider]) await club.signUp(p)
  // This is the step the owner does by hand in docs/setup-online.md.
  await club.db.query("insert into invites (email, is_admin) values ($1, true)", [admin.email])
  await join(admin)
  for (const p of [ben, cat]) {
    await run(admin, "select invite_member($1)", [` ${p.email.toUpperCase()} `])
    await join(p)
  }
}, 30_000)

describe("joining the club", () => {
  it("lets invited people in, once, and makes only the owner an admin", async () => {
    expect(await join(admin)).toEqual({ id: admin.id, name: "Ada", isAdmin: true })
    expect(await join(ben)).toEqual({ id: ben.id, name: "Ben", isAdmin: false })
    expect(await run(admin, "select * from invites")).toEqual([])
  })

  it("gives a Google account without an invite nothing at all", async () => {
    await addDrill(ben, "public")
    expect(await join(outsider)).toBeNull()
    for (const table of ["members", "invites", "drills", "favourites", "attempts", "drill_images", "storage.objects", "member_names()"]) {
      expect(await run(outsider, `select * from ${table}`)).toEqual([])
    }
    await expect(addDrill(outsider)).rejects.toThrow(/row-level security/)
    await expect(run(outsider, "select invite_member('olga@example.com')")).rejects.toThrow(/Only an admin/)
  })

  it("refuses an invited address that Google did not check", async () => {
    const faker = person("Fay")
    const unchecked = person("Uma")
    for (const p of [faker, unchecked]) await run(admin, "select invite_member($1)", [p.email])
    await club.signUp(faker, "email")
    await club.signUp(unchecked, "google", false)
    expect(await join(faker)).toBeNull()
    expect(await join(unchecked)).toBeNull()
    expect(await run(admin, "select email from invites order by email")).toHaveLength(2)
  })

  it("gives visitors who are not signed in no access", async () => {
    for (const table of ["members", "invites", "drills", "favourites", "attempts", "drill_images", "all_drills()", "member_names()"]) {
      await expect(run(null, `select * from ${table}`)).rejects.toThrow(/permission denied/)
    }
    await expect(run(null, "select join_club()")).rejects.toThrow(/permission denied/)
    expect(await run(null, "select * from storage.objects")).toEqual([])
  })

  it("lets only admins invite, cancel invites, see email addresses and remove people", async () => {
    await run(admin, "select invite_member('dan@example.com')")
    await run(admin, "select invite_member('dan@example.com')")
    expect(await run(ben, "select * from invites")).toEqual([])
    expect(await run(ben, "select * from members")).toEqual([])
    await run(ben, "delete from invites")
    expect(await run(admin, "select email from invites")).toEqual([{ email: "dan@example.com" }])
    await run(admin, "delete from invites where email = 'dan@example.com'")
    expect(await run(admin, "select * from invites")).toEqual([])
    await expect(run(ben, "select invite_member('eve@example.com')")).rejects.toThrow(/Only an admin/)
    await expect(run(ben, "select remove_member($1)", [cat.id])).rejects.toThrow(/Only an admin/)
    await expect(run(admin, "select invite_member($1)", [ben.email])).rejects.toThrow(/already a member/)
    await expect(run(admin, "select invite_member('nonsense')")).rejects.toThrow()
    await expect(run(admin, "select remove_member($1)", [admin.id])).rejects.toThrow(/yourself/)
    await expect(run(ben, "update members set is_admin = true")).rejects.toThrow(/permission denied/)
    await expect(run(ben, "insert into invites (email, is_admin) values ('x@example.com', true)")).rejects.toThrow(/permission denied/)
    expect(await run(ben, "select name from member_names() order by name")).toEqual([{ name: "Ada" }, { name: "Ben" }, { name: "Cat" }])
  })

  it("shuts a removed member out at once, and gives everything back after a new invite", async () => {
    const secret = await addDrill(ben)
    const shared = await addDrill(ben, "public")
    await run(admin, "select remove_member($1)", [ben.id])
    expect(await run(ben, "select * from drills")).toEqual([])
    expect(await join(ben)).toBeNull()
    await expect(addDrill(ben)).rejects.toThrow(/row-level security/)
    expect(await run(cat, "select id from drills")).toEqual([{ id: shared }])
    await run(admin, "select invite_member($1)", [ben.email])
    expect(await join(ben)).toMatchObject({ isAdmin: false })
    expect((await run(ben, "select id from drills")).map((d) => d.id).sort()).toEqual([secret, shared].sort())
  })
})

describe("drills", () => {
  it("start private, and cannot be added as public or in someone else's name", async () => {
    const id = await addDrill(ben)
    expect(await run(ben, "select visibility, owner_id from drills")).toEqual([{ visibility: "private", owner_id: ben.id }])
    expect(await run(cat, "select * from drills")).toEqual([])
    expect(await run(admin, "select * from drills")).toEqual([])
    await expect(run(ben, "insert into drills (id, data, visibility) values ($1, '{}', 'public')", [newId()])).rejects.toThrow(/permission denied/)
    await expect(run(ben, "insert into drills (id, data, owner_id) values ($1, '{}', $2)", [newId(), cat.id])).rejects.toThrow(/permission denied/)
    await expect(run(ben, "update drills set owner_id = $1 where id = $2", [cat.id, id])).rejects.toThrow(/permission denied/)
  })

  it("can be read by members once public, but changed only by the creator", async () => {
    const id = await addDrill(ben, "public")
    expect(await run(cat, "select id from drills")).toEqual([{ id }])
    for (const other of [cat, admin]) {
      expect(await run(other, "update drills set data = '{}', visibility = 'private' where id = $1 returning id", [id])).toEqual([])
      await expect(
        run(other, "insert into drills (id, data) values ($1, '{}') on conflict (id) do update set data = excluded.data", [id]),
      ).rejects.toThrow(/row-level security/)
    }
    expect(await run(cat, "delete from drills returning id")).toEqual([])
    await run(ben, "update drills set visibility = 'private' where id = $1", [id])
    expect(await run(cat, "select * from drills")).toEqual([])
  })

  it("stay shared when the creator saves them again", async () => {
    const id = await addDrill(ben, "public")
    await run(ben, "insert into drills (id, data) values ($1, '{\"name\":\"new\"}') on conflict (id) do update set id = excluded.id, data = excluded.data", [id])
    expect(await run(cat, "select data, visibility from drills")).toEqual([{ data: { name: "new" }, visibility: "public" }])
  })

  it("can be deleted by the creator and by an admin", async () => {
    await run(ben, "delete from drills where id = $1", [await addDrill(ben)])
    const shared = await addDrill(ben, "public")
    expect(await run(admin, "delete from drills where id = $1 returning id", [shared])).toEqual([{ id: shared }])
    expect((await club.db.query("select * from drills")).rows).toEqual([])
  })

  it("go into the admin's backup, private ones included, and nobody else can make one", async () => {
    const ids = [await addDrill(ben), await addDrill(cat, "public"), await addDrill(admin)]
    expect((await run(admin, "select id from all_drills()")).map((d) => d.id).sort()).toEqual(ids.sort())
    await expect(run(ben, "select * from all_drills()")).rejects.toThrow(/Only an admin/)
  })
})

describe("practice history and favourites", () => {
  const log = (who: Person, drill: string): Promise<unknown> =>
    run(who, "insert into attempts (id, drill_id, at, successes, tries) values ($1, $2, now(), 6, 10)", [newId(), drill])

  it("are visible only to the person who made them, even to the admin", async () => {
    const drill = await addDrill(ben, "public")
    await log(cat, drill)
    await run(cat, "insert into favourites (drill_id) values ($1)", [drill])
    for (const other of [ben, admin, outsider]) {
      expect(await run(other, "select * from attempts")).toEqual([])
      expect(await run(other, "select * from favourites")).toEqual([])
      await run(other, "delete from attempts")
      await run(other, "delete from favourites")
    }
    expect(await run(cat, "select * from attempts")).toHaveLength(1)
    expect(await run(cat, "select * from favourites")).toHaveLength(1)
    await expect(run(ben, "update attempts set successes = 0")).rejects.toThrow(/permission denied/)
  })

  it("cannot be attached to a drill you may not see, or made in someone else's name", async () => {
    const secret = await addDrill(ben)
    await expect(log(cat, secret)).rejects.toThrow(/row-level security/)
    await expect(run(cat, "insert into favourites (drill_id) values ($1)", [secret])).rejects.toThrow(/row-level security/)
    await expect(
      run(cat, "insert into attempts (id, user_id, drill_id, at, successes, tries) values ($1, $2, $3, now(), 1, 2)", [newId(), ben.id, await addDrill(cat)]),
    ).rejects.toThrow(/row-level security/)
  })
})

describe("reference pictures", () => {
  const objects = (who: Person | null): Promise<unknown[]> => run(who, "select name from storage.objects")

  it("follow their drill between private and public", async () => {
    const drill = await addDrill(ben)
    await addPicture(ben, drill)
    expect(await objects(ben)).toHaveLength(1)
    expect(await objects(cat)).toEqual([])
    expect(await run(cat, "select * from drill_images")).toEqual([])
    await run(ben, "update drills set visibility = 'public' where id = $1", [drill])
    expect(await objects(cat)).toHaveLength(1)
    expect(await run(cat, "select * from drill_images")).toHaveLength(1)
    expect(await objects(outsider)).toEqual([])
    await run(ben, "update drills set visibility = 'private' where id = $1", [drill])
    expect(await objects(cat)).toEqual([])
  })

  it("can be added and removed only by the creator, and removed by an admin", async () => {
    const drill = await addDrill(ben, "public")
    await addPicture(ben, drill)
    await expect(run(cat, "insert into drill_images (id, drill_id, width, height) values ($1, $2, 9, 9)", [newId(), drill])).rejects.toThrow(/row-level security/)
    await expect(run(cat, "insert into storage.objects (bucket_id, name) values ('drill-images', $1)", [`${drill}/x.jpg`])).rejects.toThrow(/row-level security/)
    await expect(run(cat, "insert into storage.objects (bucket_id, name) values ('drill-images', 'loose.jpg')")).rejects.toThrow(/row-level security/)
    expect(await run(cat, "delete from storage.objects returning name")).toEqual([])
    expect(await run(cat, "update storage.objects set name = 'stolen' returning name")).toEqual([])
    expect(await run(cat, "delete from drill_images returning id")).toEqual([])
    expect(await run(admin, "delete from storage.objects returning name")).toHaveLength(1)
  })

  it("of private drills can be read by the admin for the backup", async () => {
    await addPicture(ben, await addDrill(ben))
    expect(await objects(admin)).toHaveLength(1)
    expect(await run(admin, "select * from drill_images")).toHaveLength(1)
  })

  it("are kept in a bucket that is closed to the open internet and takes only small JPEGs", async () => {
    expect((await club.db.query("select public, file_size_limit, allowed_mime_types from storage.buckets")).rows).toEqual([
      { public: false, file_size_limit: 5242880, allowed_mime_types: ["image/jpeg"] },
    ])
  })
})
