import type { PathPoint, Simulation } from "../physics/simulate"
import { BallShape } from "../table/BallShape"
import { BALL_RADIUS, type Point } from "../table/geometry"
import { ballPosition } from "../table/layout"
import { MM, pathData, sx, sy } from "../table/svg"
import { firstContact } from "./judge"
import type { PlanStep, Suggestion } from "./suggestion"

const R = BALL_RADIUS * MM
const CUE = "#fff8e6"
const OBJECT = "#ffc94d"

const railTouches = (shot: Simulation): Point[] =>
  shot.events.flatMap((e) => (e.kind !== "ball" && e.kind !== "pocketed" && e.ball === "cue" ? [e.at] : []))

function Ring({ at, dashed = false, opacity = 1 }: { at: Point; dashed?: boolean; opacity?: number }) {
  return (
    <circle
      cx={sx(at)}
      cy={sy(at)}
      r={R - 2}
      fill={CUE}
      fillOpacity={0.12 * opacity}
      stroke={CUE}
      strokeOpacity={opacity}
      strokeWidth={4}
      strokeDasharray={dashed ? "10 8" : undefined}
    />
  )
}

/** Every line here is a route from the simulation. Nothing is drawn by guesswork. */
export function ShotOverlay({ suggestion, showPlan }: { suggestion: Suggestion; showPlan: boolean }) {
  const { simulation, landing, ghost, target, plan } = suggestion
  const cue = simulation.paths.cue ?? []
  const stop = ballPosition(simulation.finalLayout, "cue")
  const others = Object.entries(simulation.paths).filter(([id]) => id !== "cue")
  return (
    <g strokeLinecap="round" strokeLinejoin="round" data-testid="shot-overlay">
      <path d={pathData(landing, true)} fill={CUE} fillOpacity={0.2} stroke={CUE} strokeOpacity={0.45} strokeWidth={3} data-testid="landing-area" />
      {showPlan && plan.map((step, i) => <PlanLines key={step.target} step={step} opacity={i === 0 ? 0.5 : 0.35} />)}
      {others.map(([id, path]) => (
        <path
          key={id}
          d={pathData(path as PathPoint[])}
          fill="none"
          stroke={OBJECT}
          strokeWidth={id === String(target) ? 8 : 4}
          strokeOpacity={id === String(target) ? 1 : 0.6}
        />
      ))}
      <path d={pathData(cue)} fill="none" stroke="#0c3138" strokeOpacity={0.55} strokeWidth={13} />
      <path d={pathData(cue)} fill="none" stroke={CUE} strokeWidth={9} strokeDasharray="0.1 22" data-testid="cue-path" />
      {railTouches(simulation).map((p) => (
        <circle key={`${p.x} ${p.y}`} cx={sx(p)} cy={sy(p)} r={10} fill="none" stroke={CUE} strokeWidth={4} />
      ))}
      <Ring at={ghost} dashed />
      {stop && <Ring at={stop} />}
    </g>
  )
}

function PlanLines({ step, opacity }: { step: PlanStep; opacity: number }) {
  const { simulation, target } = step
  const contact = firstContact(simulation)?.t ?? 0
  const cue = simulation.paths.cue ?? []
  return (
    <g opacity={opacity}>
      <path d={pathData(simulation.paths[target] ?? [])} fill="none" stroke={OBJECT} strokeWidth={5} />
      <path d={pathData(cue)} fill="none" stroke={CUE} strokeWidth={5} strokeDasharray="0.1 18" />
      {cue.length > 0 && contact > 0 && <Ring at={step.ghost} dashed opacity={0.7} />}
    </g>
  )
}

/** The balls where they start, drawn above the lines. */
export function StartingBalls({ suggestion }: { suggestion: Suggestion }) {
  return (
    <>
      {suggestion.layout.balls.map((b) => (
        <BallShape key={b.id} id={b.id} at={b.position} />
      ))}
    </>
  )
}
