import type { BrowserContext, Route } from "@playwright/test"
import type { ClubDatabase, Person } from "./clubDatabase"

/**
 * Stands in for an online Supabase project in browser tests. It answers the
 * same web requests, and passes each one to a real Postgres running the real
 * migrations, as the signed-in person. So the app and the rules meet for real.
 * Only the calls this app makes are supported. Anything else fails loudly.
 */
export const FAKE_URL = "https://club.test"

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, HEAD",
  "access-control-expose-headers": "*",
}
const b64 = (value: object): string => Buffer.from(JSON.stringify(value)).toString("base64url")

/** `who` signs in when this browser presses the Google button. */
export async function connect(context: BrowserContext, club: ClubDatabase, who: Person | "cancels"): Promise<void> {
  const session = (p: Person): object => ({
    access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: p.id, exp: 4102444800, role: "authenticated" })}.c2ln`,
    token_type: "bearer",
    expires_in: 3600,
    expires_at: 4102444800,
    refresh_token: "refresh",
    user: { id: p.id, aud: "authenticated", email: p.email, app_metadata: {}, user_metadata: {}, created_at: "2026-01-01T00:00:00Z" },
  })
  const signedIn = (route: Route): { id: string } | null => {
    const token = route.request().headers().authorization?.split(".")[1]
    const claims = token ? JSON.parse(Buffer.from(token, "base64url").toString()) : {}
    return typeof claims.sub === "string" ? { id: claims.sub } : null
  }

  await context.route(`${FAKE_URL}/**`, async (route) => {
    const request = route.request()
    const url = new URL(request.url())
    const json = (body: unknown, status = 200): Promise<void> =>
      route.fulfill({ status, headers: CORS, contentType: "application/json", body: body === undefined ? "" : JSON.stringify(body) })
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: CORS })

    if (url.pathname === "/auth/v1/authorize") {
      if (url.searchParams.get("provider") !== "google") return json({ message: "Only Google is set up" }, 400)
      const back = new URL(url.searchParams.get("redirect_to") ?? "")
      if (who === "cancels") {
        back.searchParams.set("error", "access_denied")
        back.searchParams.set("error_description", "The user did not consent")
      } else back.searchParams.set("code", "one-time-code")
      return route.fulfill({ status: 302, headers: { location: back.href } })
    }
    if (url.pathname === "/auth/v1/token") return who === "cancels" ? json({ message: "No" }, 400) : json(session(who))
    if (url.pathname === "/auth/v1/logout") return json(undefined, 204)

    try {
      await club.as(signedIn(route), async (tx) => {
        const run = async (sql: string, values: unknown[]): Promise<unknown[]> => (await tx.query(sql, values)).rows
        if (url.pathname.startsWith("/storage/v1/")) return storage(route, url, run, json)
        return rest(route, url, run, json)
      })
    } catch (cause) {
      const { message, code } = cause as { message: string; code?: string }
      await json({ message, code }, code === "42501" ? 403 : 400)
    }
  })
}

type Run = (sql: string, values: unknown[]) => Promise<unknown[]>
type Json = (body: unknown, status?: number) => Promise<void>

const name = (text: string): string => {
  if (!/^[a-z_]+$/.test(text)) throw new Error(`The fake server does not understand "${text}"`)
  return text
}

async function rest(route: Route, url: URL, run: Run, json: Json): Promise<void> {
  const request = route.request()
  const path = url.pathname.replace("/rest/v1/", "")
  const body = request.postDataJSON() as Record<string, unknown> | null
  if (path.startsWith("rpc/")) {
    const args = Object.entries(body ?? {})
    const call = `public.${name(path.slice(4))}(${args.map(([k], i) => `${name(k)} => $${i + 1}`).join(", ")})`
    const rows = (await run(`select * from ${call}`, args.map(([, v]) => v))) as Record<string, unknown>[]
    const single = path === "rpc/join_club" || path === "rpc/invite_member" || path === "rpc/remove_member"
    return json(single ? (Object.values(rows[0] ?? {})[0] || null) : rows)
  }

  const table = `public.${name(path)}`
  const values: unknown[] = []
  const param = (v: unknown): string => `$${values.push(typeof v === "object" && v !== null ? JSON.stringify(v) : v)}`
  const filters: string[] = []
  let order = ""
  let page = ""
  for (const [key, value] of url.searchParams) {
    if (key === "select" || key === "on_conflict" || key === "columns") continue
    if (key === "order") order = ` order by ${name(value.split(".")[0] ?? "")}`
    else if (key === "offset" || key === "limit") page += ` ${key} ${Number(value)}`
    else if (value.startsWith("eq.")) filters.push(`${name(key)} = ${param(value.slice(3))}`)
    else if (value === "is.null") filters.push(`${name(key)} is null`)
    else throw new Error(`The fake server does not understand ${key}=${value}`)
  }
  const where = filters.length > 0 ? ` where ${filters.join(" and ")}` : ""
  const prefer = request.headers().prefer ?? ""
  const columns = (url.searchParams.get("select") ?? "*").replaceAll(/[^a-z_,*]/g, "")
  const returning = prefer.includes("return=representation") ? ` returning ${columns}` : ""

  if (request.method() === "GET") return json(await run(`select ${columns} from ${table}${where}${order}${page}`, values))
  if (request.method() === "DELETE") {
    if (where === "") throw new Error("DELETE requires a WHERE clause")
    return json(await run(`delete from ${table}${where}${returning}`, values))
  }
  const fields = Object.entries(body ?? {})
  if (request.method() === "PATCH") {
    const set = fields.map(([k, v]) => `${name(k)} = ${param(v)}`).join(", ")
    return json(await run(`update ${table} set ${set}${where}${returning}`, values))
  }
  const keys = fields.map(([k]) => name(k))
  const conflict = prefer.includes("merge-duplicates")
    ? ` on conflict (id) do update set ${keys.map((k) => `${k} = excluded.${k}`).join(", ")}`
    : prefer.includes("ignore-duplicates")
      ? " on conflict do nothing"
      : ""
  return json(await run(`insert into ${table} (${keys.join(", ")}) values (${fields.map(([, v]) => param(v)).join(", ")})${conflict}${returning}`, values), 201)
}

async function storage(route: Route, url: URL, run: Run, json: Json): Promise<void> {
  const request = route.request()
  const path = decodeURIComponent(url.pathname).replace(/^\/storage\/v1\/object\/(authenticated\/)?drill-images\/?/, "")
  if (request.method() === "GET") {
    const [row] = (await run("select content from storage.objects where bucket_id = 'drill-images' and name = $1", [path])) as { content: Uint8Array }[]
    if (!row) return json({ message: "Object not found" }, 404)
    return route.fulfill({ status: 200, headers: CORS, contentType: "image/jpeg", body: Buffer.from(row.content) })
  }
  if (request.method() === "DELETE") {
    const { prefixes } = request.postDataJSON() as { prefixes: string[] }
    return json(await run("delete from storage.objects where bucket_id = 'drill-images' and name = any($1) returning name", [prefixes]))
  }
  const sent = request.postDataBuffer() ?? Buffer.alloc(0)
  const jpeg = sent.subarray(sent.indexOf(Buffer.from([0xff, 0xd8, 0xff])), sent.lastIndexOf(Buffer.from([0xff, 0xd9])) + 2)
  if (jpeg.length < 4) return json({ message: "mime type is not supported" }, 415)
  await run("insert into storage.objects (bucket_id, name, content) values ('drill-images', $1, $2)", [path, jpeg])
  return json({ Key: `drill-images/${path}`, Id: path })
}
