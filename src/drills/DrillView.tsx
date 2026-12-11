import { useState, type FormEvent } from "react"
import { newId } from "../table/newId"
import { showDate } from "../table/showDate"
import { StrikeDisplay } from "../table/StrikeDisplay"
import { TableView } from "../table/TableView"
import { useOrientation } from "../table/useOrientation"
import { DrawingPicture } from "./DrawingLayer"
import { NumberBox } from "./DrillEditor"
import { reachedGoal, type Attempt, type Drill } from "./model"
import { Pictures } from "./Pictures"
import type { DrillStore, ListedDrill, Visibility } from "./store"

type Props = {
  drill: ListedDrill
  attempts: Attempt[]
  store: DrillStore
  /** Run a change, then reload. Problems are shown by the page around this one. */
  act: (work: () => Promise<void>) => Promise<boolean>
  /** A copy is being made. */
  adding: boolean
  onDuplicate: () => void
  onDelete: () => void
  onExport: () => void
  onOpenInShotHelper: () => void
}

export function DrillView({ drill, attempts, store, act, adding, onDuplicate, onDelete, onExport, onOpenInShotHelper }: Props) {
  const orientation = useOrientation()
  const [confirming, setConfirming] = useState(false)
  /** What was just chosen, shown until the club's server has answered. */
  const [sharingTo, setSharingTo] = useState<Visibility | null>(null)
  const { sharing } = store
  const canDelete = drill.mine || sharing?.isAdmin
  return (
    <div className="split">
      <section className="stage" aria-label="Drill drawing">
        <div className="layout-editor" data-orientation={orientation}>
          <div className="table-frame">
            <TableView label={`Drawing of ${drill.name}`} orientation={orientation} className="table">
              <DrawingPicture drawing={drill.drawing} />
            </TableView>
          </div>
        </div>
        <Pictures drill={drill} store={store} act={act} />
      </section>
      <section className="panel" aria-label="Drill details">
        <a href="#/drills">All drills</a>
        <h1>{drill.name}</h1>
        <p className="meta">
          <span className={`level ${drill.difficulty}`}>{drill.difficulty}</span> {drill.tags.join(", ")}
        </p>
        {!drill.mine && <p className="meta">By {drill.ownerName ?? "a member"}</p>}
        {drill.instructions && <p className="instructions">{drill.instructions}</p>}
        {drill.strike && <StrikeDisplay strike={drill.strike} />}
        <button type="button" className="primary" onClick={onOpenInShotHelper}>
          Open in shot helper
        </button>
        <Practice drill={drill} attempts={attempts} store={store} act={act} />

        <div className="row">
          {drill.mine && (
            <a className="button" href={`#/drills/${drill.id}/edit`}>
              Edit
            </a>
          )}
          <button type="button" disabled={adding} onClick={onDuplicate}>
            {adding ? "Copying…" : drill.mine ? "Duplicate" : "Make my own copy"}
          </button>
          {drill.mine && (
            <button type="button" onClick={onExport}>
              Export
            </button>
          )}
          {sharing && (
            <button
              type="button"
              aria-pressed={drill.favourite}
              onClick={() => void act(() => sharing.setFavourite(drill.id, !drill.favourite))}
            >
              {drill.favourite ? "★ Favourite" : "☆ Add to favourites"}
            </button>
          )}
        </div>
        {sharing && drill.mine && (
          <label className="check">
            <input
              type="checkbox"
              checked={(sharingTo ?? drill.visibility) === "public"}
              onChange={(e) => {
                if (sharingTo) return
                const wanted: Visibility = e.target.checked ? "public" : "private"
                setSharingTo(wanted)
                void act(() => sharing.setVisibility(drill.id, wanted)).finally(() => setSharingTo(null))
              }}
            />
            Share with signed-in club members, including its pictures
          </label>
        )}
        {canDelete &&
          (confirming ? (
            <div className="notice" role="alertdialog" aria-label="Delete this drill?">
              Delete this drill, its pictures and its practice history? This cannot be undone.
              <div className="row">
                <button type="button" className="danger" onClick={onDelete}>
                  Delete for good
                </button>
                <button type="button" autoFocus onClick={() => setConfirming(false)}>
                  Keep it
                </button>
              </div>
            </div>
          ) : (
            <button type="button" className="quiet" onClick={() => setConfirming(true)}>
              Delete drill
            </button>
          ))}
      </section>
    </div>
  )
}

const today = (): string => {
  const now = new Date()
  return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
}

function Practice({ drill, attempts, store, act }: { drill: Drill; attempts: Attempt[]; store: DrillStore; act: Props["act"] }) {
  const [successes, setSuccesses] = useState(0)
  const [tries, setTries] = useState(drill.goal.tries)
  const [date, setDate] = useState(today)
  const [note, setNote] = useState("")
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const history = [...attempts].sort((a, b) => b.at.localeCompare(a.at))

  const log = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (saving) return
    if (successes > tries) return setProblem("Successes cannot be more than tries.")
    const day = new Date(`${date}T00:00:00`)
    if (Number.isNaN(day.getTime())) return setProblem("Choose a date.")
    setProblem(null)
    setSaving(true)
    // Keep the time of day, so that several sessions on one date stay in order.
    const now = new Date()
    day.setHours(now.getHours(), now.getMinutes(), now.getSeconds(), now.getMilliseconds())
    const attempt: Attempt = { id: newId(), drillId: drill.id, at: day.toISOString(), successes, tries, note: note.trim() }
    if (await act(() => store.addAttempt(attempt))) {
      setSuccesses(0)
      setNote("")
    }
    setSaving(false)
  }

  return (
    <section className="practice" aria-labelledby="practice-title">
      <h2 id="practice-title">Practise</h2>
      <p>
        Goal: {drill.goal.successes} out of {drill.goal.tries}
      </p>
      <form onSubmit={(e) => void log(e)} noValidate>
        <div className="counter" role="group" aria-label="Count your successes">
          <button type="button" aria-label="One fewer success" onClick={() => setSuccesses(Math.max(0, successes - 1))}>
            −
          </button>
          <output aria-live="polite">{successes}</output>
          <button type="button" aria-label="One more success" onClick={() => setSuccesses(Math.min(tries, successes + 1))}>
            +
          </button>
        </div>
        <div className="row">
          <NumberBox label="Out of tries" value={tries} onChange={setTries} />
          <label>
            Date
            <input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </label>
        </div>
        <label>
          Note (optional)
          <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </label>
        {problem && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
        <button type="submit" disabled={saving}>
          Save attempt
        </button>
      </form>
      <h3>History</h3>
      {history.length === 0 ? (
        <p className="hint">No attempts yet.</p>
      ) : (
        <ul className="history">
          {history.map((a) => (
            <li key={a.id}>
              <div className="history-row">
                <time dateTime={a.at}>{showDate(a.at)}</time>
                <strong>
                  {a.successes}/{a.tries}
                  {reachedGoal(a, drill.goal) ? " ✓ goal" : ""}
                </strong>
                <button
                  type="button"
                  className="quiet"
                  aria-label={`Delete the attempt of ${showDate(a.at)}, ${a.successes} out of ${a.tries}`}
                  onClick={() => void act(() => store.deleteAttempt(a.id))}
                >
                  Delete
                </button>
              </div>
              <div className="bar">
                <span style={{ width: `${(100 * a.successes) / a.tries}%` }} />
              </div>
              {a.note && <p className="hint">{a.note}</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
