import { createContext } from "react"
import type { Point } from "./geometry"

/*
 * Drawings use millimetres inside the SVG, with y pointing down as SVG
 * expects. Everything stored stays in metres.
 */
export const MM = 1000

/** Cue ball lines are cream and object ball lines are yellow, everywhere in the app. */
export const CUE_LINE = "#fff8e6"
export const OBJECT_LINE = "#ffc94d"

export const sx = (p: Point): number => Math.round(p.x * MM * 10) / 10
export const sy = (p: Point): number => Math.round(-p.y * MM * 10) / 10

export function pathData(points: readonly Point[], closed = false): string {
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p)} ${sy(p)}`).join(" ")
  return closed ? `${d} Z` : d
}

/** Portrait stands the table on its end, so it fills a phone screen. */
export type Orientation = "landscape" | "portrait"

export const OrientationContext = createContext<Orientation>("landscape")

/** Turns text back upright when the table is stood on its end. */
export const uprightAngle = (orientation: Orientation): number => (orientation === "portrait" ? 90 : 0)
