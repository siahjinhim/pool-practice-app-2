import { PGlite, type Transaction } from "@electric-sql/pglite"
import { readdirSync, readFileSync } from "node:fs"

/**
 * The parts of a Supabase project that the migrations rely on. The real ones
 * need Docker or an online project, so this is a stand-in with the same names.
 */
const SUPABASE = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  grant usage on schema public to anon, authenticated;
  -- Supabase used to grant everything by default. Assume the worst, so the migration must lock things itself.
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant execute on functions to anon, authenticated;

  create schema auth; grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key, email text);
  create table auth.identities (user_id uuid references auth.users (id) on delete cascade, provider text, identity_data jsonb);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;

  create schema storage; grant usage on schema storage to anon, authenticated;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets (id), name text, content bytea, unique (bucket_id, name));
  alter table storage.objects enable row level security;
  grant select, insert, update, delete on storage.objects to anon, authenticated;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1 : array_length(string_to_array(name, '/'), 1) - 1] $$;
`

export type Person = { id: string; email: string; name: string }

export type ClubDatabase = {
  db: PGlite
  /** Run as a signed-in person, or as a visitor with null, under the real permission rules. */
  as: <T>(person: Pick<Person, "id"> | null, work: (tx: Transaction) => Promise<T>) => Promise<T>
  signUp: (person: Person, provider?: string, verified?: boolean) => Promise<void>
}

export async function openClubDatabase(): Promise<ClubDatabase> {
  const db = await PGlite.create()
  await db.exec(SUPABASE)
  for (const file of readdirSync("supabase/migrations").sort()) await db.exec(readFileSync(`supabase/migrations/${file}`, "utf8"))
  return {
    db,
    as: (person, work) =>
      db.transaction(async (tx) => {
        await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [person?.id ?? ""])
        await tx.exec(`set local role ${person ? "authenticated" : "anon"}`)
        return work(tx)
      }),
    async signUp({ id, email, name }, provider = "google", verified = true) {
      await db.query("insert into auth.users values ($1, $2)", [id, email])
      await db.query("insert into auth.identities values ($1, $2, $3)", [
        id,
        provider,
        JSON.stringify({ email, full_name: name, email_verified: verified }),
      ])
    },
  }
}
