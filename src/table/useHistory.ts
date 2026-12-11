import { useCallback, useReducer } from "react"

type History<T> = { past: T[]; present: T; future: T[] }
type Action<T> = { type: "set"; value: T } | { type: "undo" } | { type: "redo" } | { type: "reset"; value: T }

const LIMIT = 100

function reduce<T>(history: History<T>, action: Action<T>): History<T> {
  const { past, present, future } = history
  switch (action.type) {
    case "set":
      if (action.value === present) return history
      return { past: [...past.slice(-LIMIT), present], present: action.value, future: [] }
    case "undo": {
      const previous = past.at(-1)
      return previous === undefined ? history : { past: past.slice(0, -1), present: previous, future: [present, ...future] }
    }
    case "redo": {
      const [next, ...rest] = future
      return next === undefined ? history : { past: [...past, present], present: next, future: rest }
    }
    case "reset":
      return { past: [], present: action.value, future: [] }
  }
}

export type HistoryControls<T> = {
  value: T
  set: (value: T) => void
  undo: (() => void) | null
  redo: (() => void) | null
  /** Replace everything and forget the past, for example when opening another drill. */
  reset: (value: T) => void
}

export function useHistory<T>(initial: T | (() => T)): HistoryControls<T> {
  const [history, dispatch] = useReducer(reduce<T>, undefined, () => ({
    past: [],
    present: initial instanceof Function ? initial() : initial,
    future: [],
  }))
  const set = useCallback((value: T) => dispatch({ type: "set", value }), [])
  const reset = useCallback((value: T) => dispatch({ type: "reset", value }), [])
  const undo = useCallback(() => dispatch({ type: "undo" }), [])
  const redo = useCallback(() => dispatch({ type: "redo" }), [])
  return {
    value: history.present,
    set,
    reset,
    undo: history.past.length > 0 ? undo : null,
    redo: history.future.length > 0 ? redo : null,
  }
}
