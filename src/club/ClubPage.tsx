import { useEffect, useState, type FormEvent } from "react"
import { datedName, download } from "../drills/download"
import { localStore } from "../drills/localStore"
import { exportDrills, importDrills, readDrillFile } from "../drills/transfer"
import { backUpEverything, cancelInvite, inviteMember, listInvites, listMembers, removeMember, type ClubMember } from "./admin"
import { supabase } from "./client"
import { signIn, signOut, type Club } from "./useClub"

type Signed = Extract<Club, { status: "member" }>
type Message = { good: boolean; text: string }
/** Run something, and show how it went. The work may return a sentence to show. */
type Run = (work: () => Promise<string | null>) => Promise<void>

export function ClubPage({ club, retry }: { club: Club; retry: () => void }) {
  const [message, setMessage] = useState<Message | null>(null)
  const [busy, setBusy] = useState(false)

  const run: Run = async (work) => {
    if (busy) return
    setBusy(true)
    setMessage(null)
    try {
      const text = await work()
      if (text) setMessage({ good: true, text })
    } catch (cause) {
      setMessage({ good: false, text: cause instanceof Error ? cause.message : "Something went wrong. Try again." })
    }
    setBusy(false)
  }
  const leave = (
    <button type="button" disabled={busy} onClick={() => void run(async () => (await signOut(), null))}>
      Sign out
    </button>
  )

  return (
    <section className="page prose">
      <h1>Club</h1>
      {message && (
        <p className={message.good ? "notice" : "problem"} role={message.good ? "status" : "alert"}>
          {message.text}
        </p>
      )}
      {club.status === "off" && <p>This copy of the app has no club. Your drills stay on this device.</p>}
      {club.status === "checking" && <p className="empty">Checking your membership…</p>}
      {club.status === "signed-out" && (
        <>
          {club.problem && (
            <p className="problem" role="alert">
              {club.problem}
            </p>
          )}
          <p>Members can keep drills in an account, share them with the club and use each other&apos;s. You need an invite from the admin.</p>
          <button
            type="button"
            className="primary big"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await signIn()
                return null
              })
            }
          >
            Sign in with Google
          </button>
          <p className="hint">Without an account, the shot helper and your own drills work fully on this device.</p>
        </>
      )}
      {club.status === "not-invited" && (
        <>
          <p className="notice">
            {club.email} has no invite yet. Ask the club admin to invite that exact address, then press Check again.
          </p>
          <div className="row">
            <button type="button" className="primary" onClick={retry}>
              Check again
            </button>
            {leave}
          </div>
        </>
      )}
      {club.status === "unreachable" && (
        <>
          <p className="problem" role="alert">
            {club.problem}
          </p>
          <p className="hint">Until then, the Drills page shows the drills kept on this device.</p>
          <div className="row">
            <button type="button" className="primary" onClick={retry}>
              Try again
            </button>
            {leave}
          </div>
        </>
      )}
      {club.status === "member" && (
        <>
          <p>
            Signed in as <strong>{club.me.name}</strong> ({club.email}){club.me.isAdmin ? ", admin" : ""}.
          </p>
          {leave}
          <MoveDrills club={club} run={run} busy={busy} />
          <h2>Who can see what</h2>
          <ul>
            <li>New drills are private. Only you can open them.</li>
            <li>A drill you share can be opened and copied by signed-in members, with its pictures. Only you can edit it.</li>
            <li>Your practice history is visible only to you.</li>
            <li>The admin can save a backup of every drill. That backup includes private drills and their pictures, but no practice history.</li>
          </ul>
          <p className="hint">To save your own copy, use Export my drills on the Drills page.</p>
          {club.me.isAdmin && <Admin club={club} run={run} busy={busy} />}
        </>
      )}
    </section>
  )
}

function MoveDrills({ club, run, busy }: { club: Signed; run: Run; busy: boolean }) {
  const [waiting, setWaiting] = useState<number | null>(null)
  useEffect(() => {
    let current = true
    localStore.listDrills().then(
      (drills) => current && setWaiting(drills.length),
      () => current && setWaiting(0),
    )
    return () => {
      current = false
    }
  }, [])
  if (!waiting) return null
  return (
    <>
      <h2>Drills on this device</h2>
      <p>
        This device has {waiting} drill{waiting === 1 ? "" : "s"} from before you signed in. Copy them into your account with their pictures
        and practice history. They arrive as private, and the copies on this device stay.
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            const file = await exportDrills(localStore, await localStore.listDrills())
            const { added, alreadyHere } = await importDrills(club.store, readDrillFile(await file.text()))
            return `Copied ${added} drill${added === 1 ? "" : "s"} into your account. ${alreadyHere} already there.`
          })
        }
      >
        {busy ? "Working…" : "Copy them into my account"}
      </button>
    </>
  )
}

function Admin({ club, run, busy }: { club: Signed; run: Run; busy: boolean }) {
  const [people, setPeople] = useState<{ members: ClubMember[]; invites: string[] } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [address, setAddress] = useState("")
  const [leaving, setLeaving] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    if (!supabase) return
    let current = true
    Promise.all([listMembers(supabase), listInvites(supabase)]).then(
      ([members, invites]) => {
        if (!current) return
        setPeople({ members, invites })
        setProblem(null)
      },
      (cause: unknown) => current && setProblem(cause instanceof Error ? cause.message : "The member list could not be loaded."),
    )
    return () => {
      current = false
    }
  }, [version])

  if (!supabase) return null
  const db = supabase
  const change = (work: () => Promise<string | null>): Promise<void> => run(work).finally(() => setVersion((v) => v + 1))

  const invite = (e: FormEvent): void => {
    e.preventDefault()
    const wanted = address.trim().toLowerCase()
    if (wanted === "") return
    void change(async () => {
      await inviteMember(db, wanted)
      setAddress("")
      return `Invited ${wanted}. Tell them to open this app and sign in with that Google account. No email is sent.`
    })
  }

  return (
    <>
      <h2>Members</h2>
      <form className="row" onSubmit={invite}>
        <label className="grow">
          Google email address
          <input type="email" required maxLength={254} autoComplete="off" value={address} onChange={(e) => setAddress(e.target.value)} />
        </label>
        <button type="submit" disabled={busy}>
          Invite
        </button>
      </form>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <ul className="people" aria-label="Members">
        {people?.members.map((m) => (
          <li key={m.id}>
            <span>
              {m.name}
              {m.isAdmin && ", admin"}
              <br />
              <span className="hint">{m.email}</span>
            </span>
            {m.id !== club.me.id &&
              (leaving === m.id ? (
                <span className="row">
                  <button
                    type="button"
                    className="danger"
                    disabled={busy}
                    onClick={() =>
                      void change(async () => {
                        await removeMember(db, m.id)
                        setLeaving(null)
                        return `${m.name} can no longer use the club. Their drills are kept in case you invite them again.`
                      })
                    }
                  >
                    Remove {m.name}
                  </button>
                  <button type="button" onClick={() => setLeaving(null)}>
                    Keep
                  </button>
                </span>
              ) : (
                <button type="button" className="quiet" aria-label={`Remove ${m.name}…`} onClick={() => setLeaving(m.id)}>
                  Remove…
                </button>
              ))}
          </li>
        ))}
      </ul>
      {people && people.invites.length > 0 && (
        <>
          <h2>Waiting to join</h2>
          <ul className="people" aria-label="Waiting to join">
            {people.invites.map((email) => (
              <li key={email}>
                <span>{email}</span>
                <button
                  type="button"
                  className="quiet"
                  aria-label={`Cancel the invite for ${email}`}
                  disabled={busy}
                  onClick={() => void change(async () => (await cancelInvite(db, email), null))}
                >
                  Cancel
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <h2>Backup</h2>
      <p>One file with every member&apos;s drills and pictures, private ones included. Keep it somewhere safe.</p>
      <button
        type="button"
        disabled={busy}
        onClick={() =>
          void run(async () => {
            const { file, drills } = await backUpEverything(db, club.me)
            download(datedName("pool-club-backup"), file)
            return `Saved a backup of ${drills} drill${drills === 1 ? "" : "s"}.`
          })
        }
      >
        {busy ? "Working…" : "Back up every drill"}
      </button>
    </>
  )
}
