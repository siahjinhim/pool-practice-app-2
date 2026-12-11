import { useCallback, useEffect, useRef, useState } from "react"
import type { Layout } from "../table/layout"
import type { Advice } from "./suggestion"
import type { AdviceReply, AdviceRequest } from "./worker"

export type AdviceState =
  | { status: "idle" }
  | { status: "thinking"; layout: Layout }
  | { status: "done"; layout: Layout; advice: Advice }
  | { status: "failed" }

/** Longer than any real search, so only a broken one is stopped. */
const GIVE_UP_AFTER = 30_000

export function useAdvisor(): { state: AdviceState; ask: (layout: Layout) => void; clear: () => void } {
  const [state, setState] = useState<AdviceState>({ status: "idle" })
  const worker = useRef<Worker | null>(null)
  const latest = useRef(0)
  const timer = useRef<number | undefined>(undefined)

  const stop = useCallback(() => {
    window.clearTimeout(timer.current)
    worker.current?.terminate()
    worker.current = null
  }, [])
  useEffect(() => stop, [stop])

  const ask = useCallback(
    (layout: Layout) => {
      const id = ++latest.current
      const fail = (): void => {
        stop()
        setState({ status: "failed" })
      }
      worker.current ??= new Worker(new URL("./worker.ts", import.meta.url), { type: "module" })
      worker.current.onmessage = (e: MessageEvent<AdviceReply>) => {
        if (e.data.id !== latest.current) return
        window.clearTimeout(timer.current)
        setState({ status: "done", layout, advice: e.data.advice })
      }
      worker.current.onerror = fail
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(fail, GIVE_UP_AFTER)
      setState({ status: "thinking", layout })
      worker.current.postMessage({ id, layout } satisfies AdviceRequest)
    },
    [stop],
  )

  const clear = useCallback(() => {
    latest.current++
    window.clearTimeout(timer.current)
    setState({ status: "idle" })
  }, [])

  return { state, ask, clear }
}
