import { useCallback, useEffect, useMemo, useState } from "react"
import type { DrillStore } from "../drills/store"
import { readObject, readText } from "../table/parse"
import { ask } from "./ask"
import { signInProblem, supabase } from "./client"
import { clubStore, type Member } from "./clubStore"

export type Club =
  /** Built without club settings. */
  | { status: "off" }
  | { status: "checking" }
  | { status: "signed-out"; problem: string | null }
  | { status: "not-invited"; email: string }
  | { status: "unreachable"; problem: string }
  | { status: "member"; me: Member; email: string; store: DrillStore }

/** `undefined` until the saved session has been read. */
type Account = { id: string; email: string } | null | undefined
type Membership = { accountId: string; me: Member | null } | { accountId: string; problem: string }

export function useClub(): { club: Club; retry: () => void } {
  const [account, setAccount] = useState<Account>(undefined)
  const [membership, setMembership] = useState<Membership | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setAccount((old) => {
        const next = session ? { id: session.user.id, email: session.user.email ?? "" } : null
        return old && next && old.id === next.id && old.email === next.email ? old : next
      })
    })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!supabase || !account) return
    let current = true
    ask(supabase.rpc("join_club"))
      .then(readMember)
      .then(
        (me) => current && setMembership({ accountId: account.id, me }),
        (cause: unknown) =>
          current && setMembership({ accountId: account.id, problem: cause instanceof Error ? cause.message : "Something went wrong." }),
      )
    return () => {
      current = false
    }
  }, [account, attempt])

  const club = useMemo((): Club => {
    if (!supabase) return { status: "off" }
    if (account === undefined) return { status: "checking" }
    if (account === null) return { status: "signed-out", problem: signInProblem }
    if (membership?.accountId !== account.id) return { status: "checking" }
    if ("problem" in membership) return { status: "unreachable", problem: membership.problem }
    const { me } = membership
    return me ? { status: "member", me, email: account.email, store: clubStore(supabase, me) } : { status: "not-invited", email: account.email }
  }, [account, membership])

  const retry = useCallback(() => {
    setMembership(null)
    setAttempt((n) => n + 1)
  }, [])
  return { club, retry }
}

function readMember(value: unknown): Member | null {
  if (value === null) return null
  const m = readObject(value, "Your membership")
  return { id: readText(m.id, "Your membership", 64), name: readText(m.name, "Your name", 80), isAdmin: m.isAdmin === true }
}

export async function signIn(): Promise<void> {
  if (!supabase) return
  const here = window.location.origin + window.location.pathname
  await ask(supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: here, queryParams: { prompt: "select_account" } } }))
}

/** Signs out on this device only. */
export async function signOut(): Promise<void> {
  await supabase?.auth.signOut({ scope: "local" })
}
