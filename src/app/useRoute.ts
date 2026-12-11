import { useSyncExternalStore } from "react"

export type Route =
  | { page: "shots" }
  | { page: "trace" }
  | { page: "drills" }
  | { page: "drill"; id: string }
  | { page: "edit-drill"; id: string }
  | { page: "new-drill" }
  | { page: "club" }
  | { page: "help" }

function parse(hash: string): Route {
  const [first, second, third] = hash.replace(/^#\/?/, "").split("/")
  if (first === "drills") {
    if (second === "new") return { page: "new-drill" }
    if (second) return third === "edit" ? { page: "edit-drill", id: second } : { page: "drill", id: second }
    return { page: "drills" }
  }
  if (first === "trace" || first === "club" || first === "help") return { page: first }
  return { page: "shots" }
}

const subscribe = (notify: () => void): (() => void) => {
  window.addEventListener("hashchange", notify)
  return () => window.removeEventListener("hashchange", notify)
}

/** The page in the address bar, so that Back, reload and links all work. */
export function useRoute(): Route {
  return parse(useSyncExternalStore(subscribe, () => window.location.hash))
}

export const go = (path: string): void => {
  window.location.hash = `#/${path}`
}
