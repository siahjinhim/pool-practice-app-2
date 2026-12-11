import { useEffect, useState } from "react"
import type { Layout } from "../table/layout"
import { datedName, download } from "./download"
import { DrillEditor } from "./DrillEditor"
import { DrillList } from "./DrillList"
import { DrillView } from "./DrillView"
import { copyOfDrill, newDrill, type Attempt, type Drill, type DrillFilter } from "./model"
import { addStarterDrills } from "./starters"
import type { DrillStore, ListedDrill } from "./store"
import { copyPictures, exportDrills, importDrills, LARGEST_IMPORT, readDrillFile } from "./transfer"

export type DrillRoute = { page: "drills" } | { page: "drill"; id: string } | { page: "edit-drill"; id: string } | { page: "new-drill" }

type Loaded = { store: DrillStore; drills: ListedDrill[]; attempts: Attempt[] }
type Message = { kind: "good" | "bad"; text: string }

type Props = {
  store: DrillStore
  route: DrillRoute
  go: (path: string) => void
  onOpenLayout: (layout: Layout) => void
}

const EVERYTHING: DrillFilter = { text: "", difficulty: null, tag: null }
const problemText = (cause: unknown): string => (cause instanceof Error ? cause.message : "Something went wrong. Try again.")

async function readEverything(store: DrillStore): Promise<Loaded> {
  const [drills, attempts] = await Promise.all([store.listDrills(), store.listAttempts()])
  return { store, drills, attempts }
}

export function DrillsPage({ store, route, go, onOpenLayout }: Props) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [message, setMessage] = useState<Message | null>(null)
  const [filter, setFilter] = useState(EVERYTHING)
  const [fresh] = useState(newDrill)
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    let current = true
    readEverything(store).then(
      (found) => current && setLoaded(found),
      (cause: unknown) => current && setMessage({ kind: "bad", text: problemText(cause) }),
    )
    return () => {
      current = false
    }
  }, [store])
  const load = async (): Promise<void> => setLoaded(await readEverything(store))

  /** Make a change, show any problem, and refresh. Says whether it worked. */
  const act = async (work: () => Promise<void>): Promise<boolean> => {
    setMessage(null)
    let worked = true
    try {
      await work()
    } catch (cause) {
      worked = false
      setMessage({ kind: "bad", text: problemText(cause) })
    }
    await load().catch((cause: unknown) => setMessage({ kind: "bad", text: problemText(cause) }))
    return worked
  }
  /** Add drills, once, however often the button is pressed meanwhile. */
  const add = async (work: () => Promise<void>): Promise<void> => {
    if (adding) return
    setAdding(true)
    await act(work)
    setAdding(false)
  }
  const say = (text: string): void => setMessage({ kind: "good", text })

  const save = async (drill: Drill): Promise<void> => {
    await store.saveDrill(drill)
    await load()
    setMessage(null)
    go(`drills/${drill.id}`)
  }

  const ready = loaded?.store === store ? loaded : null
  const id = "id" in route ? route.id : null
  const drill = ready?.drills.find((d) => d.id === id)

  return (
    <>
      {message && (
        <p className={message.kind === "bad" ? "problem banner" : "notice banner"} role={message.kind === "bad" ? "alert" : "status"}>
          {message.text}
          <button type="button" onClick={() => setMessage(null)}>
            Close
          </button>
        </p>
      )}
      {!ready && !message && <p className="empty">Loading drills…</p>}

      {ready && route.page === "drills" && (
        <DrillList
          drills={ready.drills}
          attempts={ready.attempts}
          filter={filter}
          onFilter={setFilter}
          shared={store.sharing !== null}
          adding={adding}
          onImport={async (file) => {
            await add(async () => {
              if (file.size > LARGEST_IMPORT) throw new Error("That file is too large to be a drill export.")
              const result = await importDrills(store, readDrillFile(await file.text()))
              say(`Added ${result.added} drill${result.added === 1 ? "" : "s"}. ${result.alreadyHere} already here.`)
            })
          }}
          onExport={async () => {
            await act(async () => {
              const mine = ready.drills.filter((d) => d.mine)
              download(datedName("pool-drills"), await exportDrills(store, mine))
            })
          }}
          onAddStarters={async () => {
            await add(async () => {
              const added = await addStarterDrills(store)
              say(added === 0 ? "You already have all the starter drills." : `Added ${added} starter drills.`)
            })
          }}
        />
      )}

      {ready && route.page === "new-drill" && (
        <DrillEditor key={fresh.id} drill={fresh} isNew onSave={save} onCancel={() => go("drills")} />
      )}

      {ready && id !== null && !drill && (
        <p className="empty">
          This drill is not here. It may have been deleted. <a href="#/drills">See all drills</a>
        </p>
      )}

      {drill && route.page === "edit-drill" && drill.mine && (
        <DrillEditor key={drill.id} drill={plainDrill(drill)} isNew={false} onSave={save} onCancel={() => go(`drills/${drill.id}`)} />
      )}

      {ready && drill && (route.page === "drill" || !drill.mine) && (
        <DrillView
          key={drill.id}
          drill={drill}
          attempts={ready.attempts.filter((a) => a.drillId === drill.id)}
          store={store}
          act={act}
          onOpenInShotHelper={() => onOpenLayout(drill.drawing.layout)}
          onExport={() =>
            void act(async () => download(datedName("pool-drill"), await exportDrills(store, [drill])))
          }
          adding={adding}
          onDuplicate={() =>
            void add(async () => {
              const copy = copyOfDrill(plainDrill(drill))
              await store.saveDrill(copy)
              await copyPictures(store, drill.id, copy.id)
              go(`drills/${copy.id}`)
            })
          }
          onDelete={() =>
            void act(async () => {
              await store.deleteDrill(drill.id)
              go("drills")
            })
          }
        />
      )}
    </>
  )
}

/** The drill itself, without who owns it or who likes it. */
function plainDrill({ mine: _mine, visibility: _visibility, ownerName: _owner, favourite: _favourite, ...drill }: ListedDrill): Drill {
  return drill
}
