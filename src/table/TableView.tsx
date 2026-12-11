import type { ReactNode, Ref, SVGProps } from "react"
import { HALF_LENGTH, HALF_WIDTH, LONG_RAIL_SPAN, POCKETS, SHORT_RAIL_SPAN } from "./geometry"
import { MM, OrientationContext, sx, sy, type Orientation } from "./svg"

const L = HALF_LENGTH * MM
const W = HALF_WIDTH * MM
const CUSHION = 46
const FRAME = 130
const OUTER = { x: L + FRAME, y: W + FRAME }

/** Half of one long cushion and one short cushion, reflected to make all six. */
const longCushion = (fx: 1 | -1, fy: 1 | -1): string => {
  const from = LONG_RAIL_SPAN.from * MM
  const to = LONG_RAIL_SPAN.to * MM
  return [
    [from, W],
    [to, W],
    [to + 44, W + CUSHION],
    [from - 14, W + CUSHION],
  ]
    .map(([x = 0, y = 0]) => `${fx * x},${fy * y}`)
    .join(" ")
}
const shortCushion = (fx: 1 | -1): string => {
  const span = SHORT_RAIL_SPAN * MM
  return [
    [L, -span],
    [L, span],
    [L + CUSHION, span + 44],
    [L + CUSHION, -span - 44],
  ]
    .map(([x = 0, y = 0]) => `${fx * x},${y}`)
    .join(" ")
}

const DIAMOND = W + CUSHION + (FRAME - CUSHION) / 2
const diamonds: [number, number][] = [
  ...[-3, -2, -1, 1, 2, 3].flatMap((k): [number, number][] => [
    [(k * L) / 4, -DIAMOND],
    [(k * L) / 4, DIAMOND],
  ]),
  ...[-1, 0, 1].flatMap((k): [number, number][] => [
    [-DIAMOND - (L - W), (k * W) / 2],
    [DIAMOND + (L - W), (k * W) / 2],
  ]),
]

type Props = {
  orientation?: Orientation
  label: string
  children?: ReactNode
  /** Give this to a pointer handler to turn screen positions into table positions. */
  surfaceRef?: Ref<SVGGElement>
  ref?: Ref<SVGSVGElement>
} & Omit<SVGProps<SVGSVGElement>, "orientation" | "children" | "ref">

/** The empty table, to scale. Anything drawn inside uses the helpers in svg.ts. */
export function TableView({ orientation = "landscape", label, children, surfaceRef, ref, ...svg }: Props) {
  const portrait = orientation === "portrait"
  const { x, y } = OUTER
  return (
    <OrientationContext.Provider value={orientation}>
      <svg
        viewBox={portrait ? `${-y} ${-x} ${2 * y} ${2 * x}` : `${-x} ${-y} ${2 * x} ${2 * y}`}
        ref={ref}
        role="group"
        aria-label={label}
        xmlns="http://www.w3.org/2000/svg"
        {...svg}
      >
        <g ref={surfaceRef} transform={portrait ? "rotate(-90)" : undefined}>
          <rect x={-x} y={-y} width={2 * x} height={2 * y} rx={70} fill="#3b2a20" />
          <rect x={-L - CUSHION} y={-W - CUSHION} width={2 * (L + CUSHION)} height={2 * (W + CUSHION)} fill="#1b6573" />
          <g fill="#124852">
            {([1, -1] as const).flatMap((fx) => [
              <polygon key={`s${fx}`} points={shortCushion(fx)} />,
              ...([1, -1] as const).map((fy) => <polygon key={`l${fx}${fy}`} points={longCushion(fx, fy)} />),
            ])}
          </g>
          {POCKETS.map((p) => (
            <circle key={p.id} cx={sx(p.hole.centre)} cy={sy(p.hole.centre)} r={p.hole.radius * MM} fill="#0b0c0d" />
          ))}
          <g fill="#e9dfc7">
            {diamonds.map(([dx, dy]) => (
              <circle key={`${dx} ${dy}`} cx={dx} cy={dy} r={9} />
            ))}
          </g>
          {children}
        </g>
      </svg>
    </OrientationContext.Provider>
  )
}
