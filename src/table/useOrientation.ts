import { useSyncExternalStore } from "react"
import type { Orientation } from "./svg"

const query = "(max-width: 720px) and (orientation: portrait)"
const subscribe = (notify: () => void): (() => void) => {
  const media = window.matchMedia(query)
  media.addEventListener("change", notify)
  return () => media.removeEventListener("change", notify)
}

/** A phone held upright gets the table on its end, which makes the balls about twice as big. */
export const useOrientation = (): Orientation =>
  useSyncExternalStore(subscribe, () => (window.matchMedia(query).matches ? "portrait" : "landscape"))
