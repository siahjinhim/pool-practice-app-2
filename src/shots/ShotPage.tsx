import { useEffect, useState, type FormEvent } from "react"
import { BALL_IDS, ballPosition, objectBalls, removeBall, type BallId, type Layout } from "../table/layout"
import { LayoutEditor } from "../table/LayoutEditor"
import { deleteLayout, listLayouts, saveLayout, type SavedLayout } from "../table/savedLayouts"
import { pocketName } from "../table/pocketNames"
import { StrikeDisplay } from "../table/StrikeDisplay"
import { describePower, describeSpin } from "../table/strike"
import type { Orientation } from "../table/svg"
import type { HistoryControls } from "../table/useHistory"
import { useOrientation } from "../table/useOrientation"
import { explain } from "./explain"
import { ShotOverlay } from "./ShotOverlay"
import type { Suggestion } from "./suggestion"
import { useAdvisor } from "./useAdvisor"

type Game = 9 | 10
const ballsFor = (game: Game): BallId[] => BALL_IDS.filter((id) => id === "cue" || id <= game)

type Props = { table: HistoryControls<Layout>; onTrace: () => void }

export function ShotPage({ table, onTrace }: Props) {
  const layout = table.value
  const [chosenGame, setGame] = useState<Game>(9)
  const game: Game = ballPosition(layout, 10) ? 10 : chosenGame
  const [showPlan, setShowPlan] = useState(true)
  const { state, ask, clear } = useAdvisor()
  const orientation = useOrientation()

  // Advice belongs to one exact layout. Once a ball moves, it no longer applies.
  const current = state.status === "done" && state.layout === layout ? state.advice : null
  const thinking = state.status === "thinking" && state.layout === layout
  const suggestion = current?.kind === "suggestion" ? current.suggestion : null
  const ready = ballPosition(layout, "cue") !== undefined && objectBalls(layout).length > 0

  const chooseGame = (next: Game): void => {
    setGame(next)
    if (next === 9 && ballPosition(layout, 10)) table.set(removeBall(layout, 10))
  }

  return (
    <div className="split">
      <section className="stage" aria-label="Table">
        <LayoutEditor
          label="Pool table"
          layout={layout}
          onChange={table.set}
          balls={ballsFor(game)}
          actions={
            <>
              <button type="button" disabled={!table.undo} onClick={() => table.undo?.()}>
                Undo
              </button>
              <button type="button" disabled={!table.redo} onClick={() => table.redo?.()}>
                Redo
              </button>
            </>
          }
        >
          {suggestion && <ShotOverlay suggestion={suggestion} showPlan={showPlan} />}
        </LayoutEditor>
      </section>

      <section className="panel" aria-label="Shot advice">
        <h1>Shot helper</h1>
        <div className="segmented" role="group" aria-label="Game">
          {([9, 10] as const).map((g) => (
            <button key={g} type="button" aria-pressed={game === g} onClick={() => chooseGame(g)}>
              {g}-ball
            </button>
          ))}
        </div>
        <div className="ask-bar">
          {suggestion && (
            <p className="ask-summary" aria-hidden="true">
              <strong>{title(suggestion, orientation)}</strong>
              <br />
              {describeSpin(suggestion.strike)}, {describePower(suggestion.strike.power)}
            </p>
          )}
          <button type="button" className="primary big" disabled={!ready || thinking} onClick={() => ask(layout)}>
            {thinking ? "Working it out…" : "Suggest a shot"}
          </button>
        </div>
        <div aria-live="polite">
          {!ready && <p className="hint">Place the cue ball and at least one numbered ball.</p>}
          {state.status === "failed" && (
            <p className="problem">The shot search stopped unexpectedly. Try again, or move a ball slightly.</p>
          )}
          {current?.kind === "none" && <p className="notice">{current.message}</p>}
          {suggestion && (
            <Advice
              suggestion={suggestion}
              orientation={orientation}
              showPlan={showPlan}
              onShowPlan={setShowPlan}
              onNext={() => {
                clear()
                table.set(suggestion.simulation.finalLayout)
              }}
            />
          )}
        </div>
        <button type="button" onClick={onTrace}>
          Copy a table from a photo
        </button>
        <SavedLayouts layout={layout} onOpen={table.set} />
      </section>
    </div>
  )
}

function title(shot: Suggestion, orientation: Orientation): string {
  if (shot.kind === "pot") return `${shot.target} in the ${pocketName(shot.pocket, orientation)}`
  if (shot.kind === "hit") return `Legal hit on the ${shot.target} only`
  return `${shot.railsBeforeContact === 1 ? "One-rail" : "Two-rail"} kick at the ${shot.target} (approximate)`
}

function Advice({
  suggestion,
  orientation,
  showPlan,
  onShowPlan,
  onNext,
}: {
  suggestion: Suggestion
  orientation: Orientation
  showPlan: boolean
  onShowPlan: (show: boolean) => void
  onNext: () => void
}) {
  const { plan, planNote } = suggestion
  return (
    <article className="advice" data-testid="advice">
      <h2>{title(suggestion, orientation)}</h2>
      <p>{explain(suggestion, orientation)}</p>
      <StrikeDisplay strike={suggestion.strike} />
      {plan.length > 0 && (
        <label className="check">
          <input type="checkbox" checked={showPlan} onChange={(e) => onShowPlan(e.target.checked)} />
          Show the rough plan: {plan.map((p) => `${p.target} in the ${pocketName(p.pocket, orientation)}`).join(", then ")}
        </label>
      )}
      {planNote && <p>{planNote}</p>}
      <button type="button" onClick={onNext}>
        Set up the next shot
      </button>
      <ul className="legend" aria-label="What the lines mean">
        <li>
          <span className="key cue" /> Cue ball path
        </li>
        <li>
          <span className="key object" /> Object ball path
        </li>
        <li>
          <span className="key ghost" /> Aim here (ghost ball)
        </li>
        <li>
          <span className="key area" /> Where the cue ball should stop
        </li>
      </ul>
      <p className="hint">
        Paths are approximate. Real cloth, rails and balls differ. If you miss the position, move the cue ball to where it
        stopped and ask again. Side spin also pushes the cue ball slightly off your aim line, which is not shown.
      </p>
    </article>
  )
}

function SavedLayouts({ layout, onOpen }: { layout: Layout; onOpen: (layout: Layout) => void }) {
  const [saved, setSaved] = useState<SavedLayout[]>([])
  const [name, setName] = useState("")
  const [problem, setProblem] = useState<string | null>(null)

  const run = async (work: () => Promise<void>): Promise<void> => {
    try {
      await work()
      setSaved(await listLayouts())
      setProblem(null)
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "Saved layouts are not available.")
    }
  }
  useEffect(() => {
    let current = true
    listLayouts().then(
      (found) => current && setSaved(found),
      (cause: unknown) => current && setProblem(cause instanceof Error ? cause.message : "Saved layouts are not available."),
    )
    return () => {
      current = false
    }
  }, [])

  const save = (e: FormEvent): void => {
    e.preventDefault()
    void run(() => saveLayout(name.trim() || `Layout ${saved.length + 1}`, layout)).then(() => setName(""))
  }

  return (
    <details className="saved">
      <summary>Saved layouts ({saved.length})</summary>
      <form className="row" onSubmit={save}>
        <label className="grow">
          Name
          <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </label>
        <button type="submit" disabled={layout.balls.length === 0}>
          Save this layout
        </button>
      </form>
      {problem && (
        <p className="problem" role="alert">
          {problem}
        </p>
      )}
      <ul>
        {saved.map((s) => (
          <li key={s.id}>
            <button type="button" onClick={() => onOpen(s.layout)}>
              {s.name}
            </button>
            <button type="button" className="quiet" aria-label={`Delete the layout ${s.name}`} onClick={() => void run(() => deleteLayout(s.id))}>
              Delete
            </button>
          </li>
        ))}
      </ul>
    </details>
  )
}
