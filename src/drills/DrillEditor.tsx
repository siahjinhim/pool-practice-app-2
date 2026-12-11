import { useEffect, useState, type FormEvent } from "react"
import { BALL_IDS } from "../table/layout"
import { distance, type Point } from "../table/geometry"
import { LayoutEditor, type TableTool } from "../table/LayoutEditor"
import { SpinBall } from "../table/SpinBall"
import { CENTRE_STRIKE, describePower, describeSpin, MAX_POWER, MIN_POWER } from "../table/strike"
import { sx, sy } from "../table/svg"
import { useHistory } from "../table/useHistory"
import { DrawingLayer, LineShape, NotesLayer } from "./DrawingLayer"
import { clearDraft, loadDraft, saveDraft } from "./drafts"
import {
  addLine,
  addNote,
  addZone,
  changeLine,
  changeNote,
  dragHandle,
  handles,
  pick,
  removeSelected,
  snapToBall,
  type Handle,
  type Selection,
} from "./drawing"
import { readDrill } from "./parse"
import { DIFFICULTIES, parseTags, type Drawing, type Drill, type DrillLine } from "./model"

type ToolName = "balls" | "cue-line" | "object-line" | "zone" | "note" | "adjust"

const TOOLS: { name: ToolName; label: string; hint: string }[] = [
  { name: "balls", label: "Balls", hint: "" },
  { name: "cue-line", label: "Cue ball path", hint: "Drag to draw a straight path, or tap point by point for bends. Press Finish path when done." },
  { name: "object-line", label: "Object ball path", hint: "Drag to draw a straight path, or tap point by point for bends. Press Finish path when done." },
  { name: "zone", label: "Target zone", hint: "Tap where the cue ball should finish. Then drag the edge dot to resize it." },
  { name: "note", label: "Note", hint: "Tap where the note goes, then type it below." },
  { name: "adjust", label: "Adjust", hint: "Tap a path, zone or note to change it. Drag the small middle dots to bend a path." },
]

/** Finger-sized reach, in metres on the table. */
const REACH = 0.07
const MINIMUM_LINE = 0.04

type Props = {
  drill: Drill
  isNew: boolean
  onSave: (drill: Drill) => Promise<void>
  onCancel: () => void
}

export function DrillEditor({ drill: saved, isNew, onSave, onCancel }: Props) {
  const draftKey = isNew ? "new" : saved.id
  const [restored, setRestored] = useState(() => loadDraft(draftKey))
  const [form, setForm] = useState(() => restored ?? saved)
  const [tagText, setTagText] = useState(form.tags.join(", "))
  const history = useHistory<Drawing>(form.drawing)
  const [toolName, setToolName] = useState<ToolName>("balls")
  const [pending, setPending] = useState<Point[]>([])
  const [selection, setSelection] = useState<Selection | null>(null)
  const [dragging, setDragging] = useState<{ handle: Handle; preview: Drawing } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [pressedAt, setPressedAt] = useState<Point | null>(null)

  const drawing = dragging?.preview ?? history.value
  const current: Drill = { ...form, tags: parseTags(tagText), drawing: history.value }
  const changed = JSON.stringify(current) !== JSON.stringify(saved)

  useEffect(() => {
    if (changed) saveDraft(draftKey, current)
    else clearDraft(draftKey)
  })

  const choose = (name: ToolName): void => {
    finishLine()
    setToolName(name)
    if (name !== "adjust") setSelection(null)
  }

  const lineBall: DrillLine["ball"] | null = toolName === "cue-line" ? "cue" : toolName === "object-line" ? "object" : null

  const finishLine = (): void => {
    if (lineBall && pending.length >= 2) history.set(addLine(history.value, lineBall, pending).drawing)
    setPending([])
  }

  const commit = ({ drawing: next, added }: { drawing: Drawing; added: Selection }): void => {
    history.set(next)
    setSelection(added)
    setToolName("adjust")
  }

  const lineTool: TableTool = {
    onPointerDown(at) {
      const point = pending.length === 0 ? snapToBall(at, history.value.layout) : at
      setPressedAt(point)
      setPending([...pending, point])
    },
    onPointerMove(at, e) {
      if (e.buttons === 0 || !pressedAt || distance(pressedAt, at) < MINIMUM_LINE) return
      // Dragging stretches the newest segment.
      setPending((points) => (points.length === 1 ? [pressedAt, at] : [...points.slice(0, -1), at]))
    },
    onPointerUp() {
      setPressedAt(null)
      setPending((points) => points.filter((p, i) => i === 0 || distance(p, points[i - 1] ?? p) > 0.015))
    },
  }

  const adjustTool: TableTool = {
    onPointerDown(at) {
      const handle = handles(drawing, selection)
        .filter((h) => distance(h.at, at) < REACH)
        .sort((a, b) => distance(a.at, at) - distance(b.at, at))[0]
      if (selection && handle) setDragging({ handle, preview: drawing })
      else setSelection(pick(drawing, at, REACH))
    },
    onPointerMove(at, e) {
      if (dragging && selection && e.buttons !== 0) {
        setDragging({ ...dragging, preview: dragHandle(history.value, selection, dragging.handle, at) })
      }
    },
    onPointerUp() {
      if (dragging) history.set(dragging.preview)
      setDragging(null)
    },
  }

  const tools: Record<ToolName, TableTool | null> = {
    balls: null,
    "cue-line": lineTool,
    "object-line": lineTool,
    zone: { onPointerDown: (at) => commit(addZone(history.value, at)) },
    note: { onPointerDown: (at) => commit(addNote(history.value, at)) },
    adjust: adjustTool,
  }

  const submit = async (e: FormEvent): Promise<void> => {
    e.preventDefault()
    if (saving) return
    const unfinished = lineBall && pending.length >= 2 ? addLine(history.value, lineBall, pending).drawing : history.value
    const drill: Drill = { ...current, name: form.name.trim(), drawing: unfinished, updatedAt: new Date().toISOString() }
    if (drill.name === "") return setProblem("Give the drill a name.")
    if (drill.drawing.layout.balls.length === 0) return setProblem("Put at least one ball on the table.")
    if (drill.goal.successes > drill.goal.tries) return setProblem("The goal cannot be more successes than tries.")
    setSaving(true)
    setProblem(null)
    try {
      // The same check as when it is opened again, so nothing is saved that could not be read back.
      await onSave(readDrill(drill))
      clearDraft(draftKey)
    } catch (cause) {
      setProblem(cause instanceof Error ? cause.message : "The drill could not be saved.")
    } finally {
      setSaving(false)
    }
  }

  const discard = (): void => {
    clearDraft(draftKey)
    setRestored(null)
    setForm(saved)
    setTagText(saved.tags.join(", "))
    history.reset(saved.drawing)
    setSelection(null)
    setPending([])
  }

  const tool = tools[toolName]
  const line = selection?.kind === "line" ? drawing.lines.find((l) => l.id === selection.id) : undefined
  const note = selection?.kind === "note" ? drawing.notes.find((n) => n.id === selection.id) : undefined
  const undoButtons = (
    <>
      <button type="button" disabled={!history.undo} onClick={() => history.undo?.()}>
        Undo
      </button>
      <button type="button" disabled={!history.redo} onClick={() => history.redo?.()}>
        Redo
      </button>
    </>
  )

  return (
    <form className="split" onSubmit={(e) => void submit(e)} noValidate>
      <section className="stage" aria-label="Drill drawing">
        {restored && (
          <p className="notice" role="status">
            Your unsaved changes were restored.
            <button type="button" onClick={discard}>
              Discard them
            </button>
          </p>
        )}
        <div className="toolbar" role="group" aria-label="Drawing tools">
          {TOOLS.map((t) => (
            <button key={t.name} type="button" aria-pressed={toolName === t.name} onClick={() => choose(t.name)}>
              {t.label}
            </button>
          ))}
        </div>
        <LayoutEditor
          label="Drill table"
          layout={drawing.layout}
          onChange={(layout) => history.set({ ...history.value, layout })}
          balls={BALL_IDS}
          tool={tool}
          actions={undoButtons}
          above={
            <>
              <NotesLayer notes={drawing.notes} />
              {toolName === "adjust" &&
                handles(drawing, selection).map((h, i) => (
                  <circle
                    key={`${h.kind}${i}`}
                    cx={sx(h.at)}
                    cy={sy(h.at)}
                    r={h.kind === "bend" ? 14 : 22}
                    fill={h.kind === "bend" ? "#0e1517" : "#ffffff"}
                    stroke="#5cc3de"
                    strokeWidth={7}
                    pointerEvents="none"
                  />
                ))}
            </>
          }
        >
          <DrawingLayer drawing={drawing} />
          {lineBall && pending.length >= 2 && (
            <LineShape line={{ ball: lineBall, style: lineBall === "cue" ? "dotted" : "solid", points: pending, curved: false }} />
          )}
          {lineBall && pending.map((p) => <circle key={`${p.x} ${p.y}`} cx={sx(p)} cy={sy(p)} r={12} fill="#fff" />)}
        </LayoutEditor>
        {tool && (
          <div className="tool-options">
            <p className="hint">{TOOLS.find((t) => t.name === toolName)?.hint}</p>
            {lineBall && (
              <button type="button" disabled={pending.length < 2} onClick={finishLine}>
                Finish path
              </button>
            )}
            {undoButtons}
            {line && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    history.set(
                      changeLine(history.value, line.id, (l) => ({ ...l, style: l.style === "dotted" ? "solid" : "dotted" })),
                    )
                  }
                >
                  Make {line.style === "dotted" ? "solid" : "dotted"}
                </button>
                <button
                  type="button"
                  aria-pressed={line.curved}
                  onClick={() => history.set(changeLine(history.value, line.id, (l) => ({ ...l, curved: !l.curved })))}
                >
                  Smooth curve
                </button>
              </>
            )}
            {note && (
              <label className="grow">
                Note text
                <input
                  value={note.text}
                  maxLength={80}
                  onChange={(e) => history.set(changeNote(history.value, note.id, (n) => ({ ...n, text: e.target.value })))}
                />
              </label>
            )}
            {toolName === "adjust" && selection && (
              <button
                type="button"
                className="danger"
                onClick={() => {
                  history.set(removeSelected(history.value, selection))
                  setSelection(null)
                }}
              >
                Delete {selection.kind === "line" ? "path" : selection.kind}
              </button>
            )}
          </div>
        )}
      </section>

      <section className="panel" aria-label="Drill details">
        <h1>{isNew ? "New drill" : "Edit drill"}</h1>
        <label>
          Name
          <input value={form.name} maxLength={100} onChange={(e) => setForm({ ...form, name: e.target.value })} />
        </label>
        <label>
          Instructions
          <textarea
            rows={5}
            maxLength={5000}
            value={form.instructions}
            onChange={(e) => setForm({ ...form, instructions: e.target.value })}
          />
        </label>
        <div className="row">
          <label>
            Difficulty
            <select
              value={form.difficulty}
              onChange={(e) => setForm({ ...form, difficulty: DIFFICULTIES.find((d) => d === e.target.value) ?? "beginner" })}
            >
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {d[0]?.toUpperCase() + d.slice(1)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Tags, separated by commas
            <input value={tagText} placeholder="draw, position" onChange={(e) => setTagText(e.target.value)} />
          </label>
        </div>
        <fieldset className="goal">
          <legend>Success goal</legend>
          <NumberBox label="Successes" value={form.goal.successes} onChange={(successes) => setForm({ ...form, goal: { ...form.goal, successes } })} />
          <span>out of</span>
          <NumberBox label="Tries" value={form.goal.tries} onChange={(tries) => setForm({ ...form, goal: { ...form.goal, tries } })} />
        </fieldset>
        <fieldset>
          <legend>Spin and power</legend>
          <label className="check">
            <input
              type="checkbox"
              checked={form.strike !== null}
              onChange={(e) => setForm({ ...form, strike: e.target.checked ? CENTRE_STRIKE : null })}
            />
            Say how to hit the cue ball
          </label>
          {form.strike && (
            <div className="strike">
              <SpinBall strike={form.strike} size={140} onChange={(tips) => form.strike && setForm({ ...form, strike: { ...form.strike, ...tips } })} />
              <div className="grow">
                <p>{describeSpin(form.strike)}</p>
                <label>
                  Power: {describePower(form.strike.power)}
                  <input
                    type="range"
                    min={MIN_POWER}
                    max={MAX_POWER}
                    value={form.strike.power}
                    onChange={(e) => form.strike && setForm({ ...form, strike: { ...form.strike, power: Number(e.target.value) } })}
                  />
                </label>
                <button type="button" onClick={() => form.strike && setForm({ ...form, strike: { ...form.strike, tipsRight: 0, tipsHigh: 0 } })}>
                  Centre ball
                </button>
              </div>
            </div>
          )}
        </fieldset>
        {problem && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
        <div className="row sticky-actions">
          <button type="submit" className="primary" disabled={saving}>
            {saving ? "Saving…" : "Save drill"}
          </button>
          <button
            type="button"
            onClick={() => {
              clearDraft(draftKey)
              onCancel()
            }}
          >
            {changed ? "Discard and close" : "Close"}
          </button>
        </div>
      </section>
    </form>
  )
}

/** A whole number from 1 to 1000 that can be cleared while typing. */
export function NumberBox({
  label,
  value,
  onChange,
  low = 1,
}: {
  label: string
  value: number
  onChange: (value: number) => void
  low?: number
}) {
  const [text, setText] = useState<string | null>(null)
  return (
    <label>
      {label}
      <input
        type="number"
        inputMode="numeric"
        min={low}
        max={1000}
        value={text ?? String(value)}
        onChange={(e) => {
          setText(e.target.value)
          const n = Math.round(Number(e.target.value))
          if (e.target.value !== "" && Number.isFinite(n)) onChange(Math.min(1000, Math.max(low, n)))
        }}
        onBlur={() => setText(null)}
      />
    </label>
  )
}
