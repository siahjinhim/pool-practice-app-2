import type { Layout } from "../table/layout"
import { recommend } from "./recommend"
import type { Advice } from "./suggestion"

/** The search runs here, away from the page, so that the page never freezes. */
export type AdviceRequest = { id: number; layout: Layout }
export type AdviceReply = { id: number; advice: Advice }

self.onmessage = (e: MessageEvent<AdviceRequest>) => {
  const { id, layout } = e.data
  self.postMessage({ id, advice: recommend(layout) } satisfies AdviceReply)
}
