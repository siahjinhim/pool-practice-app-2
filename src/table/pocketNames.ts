import type { PocketId } from "./geometry"
import type { Orientation } from "./svg"

/** Pocket names match the picture, so they change when the table stands on its end. */
const NAMES: Record<Orientation, Record<PocketId, string>> = {
  landscape: {
    "top-left": "top left corner",
    "top-middle": "top side pocket",
    "top-right": "top right corner",
    "bottom-left": "bottom left corner",
    "bottom-middle": "bottom side pocket",
    "bottom-right": "bottom right corner",
  },
  portrait: {
    "top-left": "bottom left corner",
    "top-middle": "left side pocket",
    "top-right": "top left corner",
    "bottom-left": "bottom right corner",
    "bottom-middle": "right side pocket",
    "bottom-right": "top right corner",
  },
}

export const pocketName = (id: PocketId, orientation: Orientation): string => NAMES[orientation][id]
