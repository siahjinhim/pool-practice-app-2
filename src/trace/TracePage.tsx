import { useEffect, useRef, useState } from "react"
import { ballName } from "../table/ballStyle"
import { BallShape } from "../table/BallShape"
import { BallToken } from "../table/BallToken"
import type { Point } from "../table/geometry"
import { BALL_IDS, EMPTY_LAYOUT, type BallId, type Layout } from "../table/layout"
import { preparePicture } from "../table/preparePicture"
import { TableView } from "../table/TableView"
import type { Four } from "./perspective"
import { PhotoView, type Grip, type Photo } from "./PhotoView"
import { CORNER_STEPS, findTable, isOnTable, layoutFromMarks, type Mark, type View } from "./tableInPhoto"

type Props = {
  onUse: (layout: Layout) => void
  /** Give the photo only when the player chose to keep it with the drill. */
  onSaveDrill: (layout: Layout, photo: Omit<Photo, "url"> | null) => Promise<void>
}

/** A tapped spot waiting for a number, or a marked ball being changed. */
type Spot = { pixel: Point; ball: BallId | null }

const asFour = ([a, b, c, d]: readonly Point[]): Four | null => (a && b && c && d ? [a, b, c, d] : null)

export function TracePage({ onUse, onSaveDrill }: Props) {
  const [stand, setStand] = useState<View["stand"] | null>(null)
  const [turned, setTurned] = useState(false)
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [corners, setCorners] = useState<Point[]>([])
  const [marks, setMarks] = useState<Mark[]>([])
  const [spot, setSpot] = useState<Spot | null>(null)
  const [keepPhoto, setKeepPhoto] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  const url = photo?.url
  useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url])

  const taps = asFour(corners)
  const table = taps && stand ? findTable(taps, { stand, turned }) : null
  const layout = table ? layoutFromMarks(table, marks) : EMPTY_LAYOUT

  const openPhoto = async (chosen: File): Promise<void> => {
    setBusy(true)
    setProblem(null)
    try {
      const prepared = await preparePicture(chosen)
      setPhoto({ ...prepared, url: URL.createObjectURL(prepared.picture) })
      setCorners([])
      setMarks([])
      setSpot(null)
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "That photo could not be opened.")
    }
    setBusy(false)
  }

  const place = (at: Point, grip: Grip | null, moved: boolean): void => {
    setProblem(null)
    if (grip?.kind === "corner") {
      if (moved) setCorners(corners.map((c, i) => (i === grip.index ? at : c)))
      return
    }
    if (corners.length < 4) {
      setCorners([...corners, at])
      return
    }
    if (!table) return
    if (!isOnTable(table.toTable(at))) {
      setProblem("That spot is not on the cloth. Tap where the ball touches the table.")
      return
    }
    if (grip) {
      const pixel = moved ? at : (marks.find((m) => m.ball === grip.ball)?.pixel ?? at)
      setMarks(marks.map((m) => (m.ball === grip.ball ? { ...m, pixel } : m)))
      setSpot(moved ? null : { pixel, ball: grip.ball })
      return
    }
    setSpot({ pixel: at, ball: null })
  }

  const nameSpot = (ball: BallId): void => {
    if (!spot) return
    setMarks([...marks.filter((m) => m.ball !== ball && m.ball !== spot.ball), { ball, pixel: spot.pixel }])
    setSpot(null)
  }

  const startAgain = (): void => {
    setCorners([])
    setMarks([])
    setSpot(null)
    setProblem(null)
  }

  const saveDrill = async (): Promise<void> => {
    if (!photo || busy) return
    setBusy(true)
    setProblem(null)
    try {
      const { picture, width, height } = photo
      await onSaveDrill(layout, keepPhoto ? { picture, width, height } : null)
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "The drill could not be saved.")
      setBusy(false)
    }
  }

  const standButtons = (
    <div className="segmented" role="group" aria-label="Where did you stand to take the photo?">
      <button type="button" aria-pressed={stand === "end"} onClick={() => setStand("end")}>
        At an end
      </button>
      <button type="button" aria-pressed={stand === "side"} onClick={() => setStand("side")}>
        At a side
      </button>
    </div>
  )
  const picker = (
    <input
      ref={file}
      type="file"
      accept="image/*"
      hidden
      aria-label="Photo of the table"
      onChange={(e) => {
        const chosen = e.target.files?.[0]
        e.target.value = ""
        if (chosen) void openPhoto(chosen)
      }}
    />
  )
  const trouble = problem && (
    <p className="problem" role="alert">
      {problem}
    </p>
  )

  if (!photo || !stand) {
    return (
      <section className="page prose">
        <h1>Copy a table from a photo</h1>
        <p>
          Take the photo from as high as you can, with all four corner pockets in view. The photo stays on this device unless you
          choose to attach it to a drill.
        </p>
        <h2>1. Where did you stand?</h2>
        {standButtons}
        <p className="hint">At an end means behind a short rail. At a side means behind a long rail.</p>
        <h2>2. Choose the photo</h2>
        <button type="button" className="primary big" disabled={!stand || busy} onClick={() => file.current?.click()}>
          {busy ? "Opening…" : "Take or choose a photo"}
        </button>
        {trouble}
        {picker}
      </section>
    )
  }

  const step = CORNER_STEPS[corners.length]
  return (
    <div className="split">
      <section className="stage" aria-label="Photo">
        <PhotoView photo={photo} corners={corners} marks={marks.filter((m) => m.ball !== spot?.ball)} spot={spot?.pixel ?? null} table={table} onPlace={place} />
      </section>
      <section className="panel" aria-label="Tracing steps">
        <h1>Copy a table from a photo</h1>
        {trouble}
        {step && (
          <div role="status">
            <h2>
              Corner {corners.length + 1} of 4: tap the {step} pocket
            </h2>
            <p className="hint">Near means close to you. Press, slide until the lens is on the middle of the pocket, then let go.</p>
          </div>
        )}
        {corners.length === 4 && !table && (
          <p className="problem" role="alert">
            Those four corners do not make a table. Drag them into place, or start again in the order: {CORNER_STEPS.join(", ")}.
          </p>
        )}
        {table && (
          <>
            <div role="status">
              <h2>{spot ? "Which ball is this?" : "Tap each ball where it touches the cloth"}</h2>
              <p className="hint">
                {spot
                  ? "Choose its number. A ball you already placed moves here."
                  : "Tapping the top of a ball puts it in the wrong place. Drag any mark to correct it, or tap it to change it."}
              </p>
            </div>
            {spot && (
              <>
                <div className="tray" role="group" aria-label="Ball numbers">
                  {BALL_IDS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      className={marks.some((m) => m.ball === id) ? "tray-ball used" : "tray-ball"}
                      aria-pressed={spot.ball === id}
                      aria-label={ballName(id)}
                      onClick={() => nameSpot(id)}
                    >
                      <BallToken id={id} />
                    </button>
                  ))}
                </div>
                <div className="row">
                  {spot.ball !== null && (
                    <button
                      type="button"
                      className="danger"
                      onClick={() => {
                        setMarks(marks.filter((m) => m.ball !== spot.ball))
                        setSpot(null)
                      }}
                    >
                      Remove {ballName(spot.ball).toLowerCase()}
                    </button>
                  )}
                  <button type="button" onClick={() => setSpot(null)}>
                    Cancel
                  </button>
                </div>
              </>
            )}
            <TableView label="Copied table">
              {layout.balls.map((b) => (
                <BallShape key={b.id} id={b.id} at={b.position} />
              ))}
            </TableView>
            <p className="hint">
              The blue outline on the photo should follow the cushions, with a circle on each side pocket. If it does not, drag the
              numbered corners or change where you stood.
            </p>
          </>
        )}
        {standButtons}
        {table && (
          <>
            <button type="button" aria-pressed={turned} onClick={() => setTurned(!turned)}>
              Turn the table half way round
            </button>
            <button type="button" className="primary big" disabled={layout.balls.length === 0} onClick={() => onUse(layout)}>
              Use this table
            </button>
            <p className="hint">You can still drag the balls afterwards.</p>
            <label className="check">
              <input type="checkbox" checked={keepPhoto} onChange={(e) => setKeepPhoto(e.target.checked)} />
              Attach the photo if I save a drill
            </label>
            <button type="button" disabled={layout.balls.length === 0 || busy} onClick={() => void saveDrill()}>
              Save as a drill
            </button>
          </>
        )}
        <div className="row">
          {corners.length > 0 && (
            <button type="button" onClick={startAgain}>
              Start again
            </button>
          )}
          <button type="button" disabled={busy} onClick={() => file.current?.click()}>
            Choose another photo
          </button>
        </div>
        {picker}
      </section>
    </div>
  )
}
