import { SpinBall } from "./SpinBall"
import { describePower, describeSpin, MAX_POWER, type CueStrike } from "./strike"

/** Spin and power, shown the same way for suggestions and drills. */
export function StrikeDisplay({ strike }: { strike: CueStrike }) {
  return (
    <div className="strike">
      <SpinBall strike={strike} />
      <dl>
        <dt>Spin</dt>
        <dd data-testid="spin-words">{describeSpin(strike)}</dd>
        <dt>Power</dt>
        <dd data-testid="power-words">{describePower(strike.power)}</dd>
        <dd aria-hidden="true" className="power-bar">
          {Array.from({ length: MAX_POWER }, (_, i) => (
            <span key={i} className={i < Math.round(strike.power) ? "on" : ""} />
          ))}
        </dd>
      </dl>
    </div>
  )
}
