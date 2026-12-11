import { useRef, type PointerEvent } from "react"
import { clampTips, describeSpin, MAX_TIPS, type CueStrike } from "./strike"

/** The circle drawn for the furthest safe hit, inside a ball of radius 50. */
const LIMIT = 30

/** A cue ball picture with a dot where the tip should strike. Give onChange to make it editable. */
export function SpinBall({
  strike,
  size = 120,
  onChange,
}: {
  strike: Pick<CueStrike, "tipsRight" | "tipsHigh">
  size?: number
  onChange?: (tips: { tipsRight: number; tipsHigh: number }) => void
}) {
  const ref = useRef<SVGSVGElement>(null)
  const pick = (e: PointerEvent): void => {
    const box = ref.current?.getBoundingClientRect()
    if (!box || !onChange || e.buttons === 0) return
    const half = (v: number): number => Math.round(v * 2) / 2
    const x = (((e.clientX - box.left) / box.width) * 104 - 52) / LIMIT
    const y = (((e.clientY - box.top) / box.height) * 104 - 52) / LIMIT
    const tips = clampTips(x * MAX_TIPS, -y * MAX_TIPS)
    onChange(clampTips(half(tips.tipsRight), half(tips.tipsHigh)))
  }
  const x = (strike.tipsRight / MAX_TIPS) * LIMIT
  const y = (-strike.tipsHigh / MAX_TIPS) * LIMIT
  return (
    <svg
      ref={ref}
      className="spin-ball"
      width={size}
      height={size}
      viewBox="-52 -52 104 104"
      role="img"
      aria-label={`Hit the cue ball at: ${describeSpin(strike)}`}
      style={onChange ? { touchAction: "none", cursor: "crosshair" } : undefined}
      onPointerDown={(e) => {
        if (onChange) e.currentTarget.setPointerCapture(e.pointerId)
        pick(e)
      }}
      onPointerMove={pick}
    >
      <circle r={50} fill="#f7f2e6" />
      <g fill="none" stroke="#9b9382" strokeWidth={1}>
        {[1, 2, 3].map((tip) => (
          <circle key={tip} r={(tip / MAX_TIPS) * LIMIT} strokeDasharray={tip === 3 ? undefined : "2 3"} />
        ))}
        <path d={`M${-LIMIT} 0H${LIMIT}M0 ${-LIMIT}V${LIMIT}`} />
      </g>
      <circle cx={x} cy={y} r={7} fill="#c23b3b" stroke="#fff" strokeWidth={1.5} data-testid="tip-dot" />
    </svg>
  )
}
