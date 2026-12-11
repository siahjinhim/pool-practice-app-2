import { useContext, useId } from "react"
import { ballStyle } from "./ballStyle"
import { BALL_RADIUS, type Point } from "./geometry"
import type { BallId } from "./layout"
import { MM, OrientationContext, sx, sy, uprightAngle } from "./svg"

const R = BALL_RADIUS * MM

export function BallShape({ id, at }: { id: BallId; at: Point }) {
  const clip = useId()
  const style = ballStyle(id)
  const angle = uprightAngle(useContext(OrientationContext))
  return (
    <g transform={`translate(${sx(at)} ${sy(at)}) rotate(${angle})`}>
      <circle r={R} cx={3} cy={5} fill="#000" opacity={0.35} />
      <circle r={R} fill={style.striped ? "#f7f2e6" : style.colour} />
      {style.striped && (
        <>
          <clipPath id={clip}>
            <circle r={R} />
          </clipPath>
          <rect x={-R} y={-R * 0.64} width={2 * R} height={R * 1.28} fill={style.colour} clipPath={`url(#${clip})`} />
        </>
      )}
      {id === "cue" ? (
        <circle r={5} fill={style.number} />
      ) : (
        <text
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={id === 10 ? 29 : 35}
          fontWeight={800}
          fontFamily="system-ui, sans-serif"
          fill={style.number}
        >
          {id}
        </text>
      )}
      <circle r={R - 1} fill="none" stroke="#000" strokeOpacity={0.35} strokeWidth={2} />
    </g>
  )
}
