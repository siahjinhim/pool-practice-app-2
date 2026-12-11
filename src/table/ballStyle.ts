import type { BallId } from "./layout"

type BallStyle = { colour: string; striped: boolean; number: string }

const STYLES: Record<BallId, BallStyle> = {
  cue: { colour: "#f7f2e6", striped: false, number: "#c23b3b" },
  1: { colour: "#f5c518", striped: false, number: "#1a1a1a" },
  2: { colour: "#1f55c4", striped: false, number: "#ffffff" },
  3: { colour: "#d7262b", striped: false, number: "#ffffff" },
  4: { colour: "#6b3fa0", striped: false, number: "#ffffff" },
  5: { colour: "#f07a1a", striped: false, number: "#1a1a1a" },
  6: { colour: "#12804a", striped: false, number: "#ffffff" },
  7: { colour: "#7d1f2b", striped: false, number: "#ffffff" },
  8: { colour: "#17181a", striped: false, number: "#ffffff" },
  9: { colour: "#f5c518", striped: true, number: "#1a1a1a" },
  10: { colour: "#1f55c4", striped: true, number: "#ffffff" },
}

export const ballStyle = (id: BallId): BallStyle => STYLES[id]
export const ballName = (id: BallId): string => (id === "cue" ? "Cue ball" : `${id} ball`)
