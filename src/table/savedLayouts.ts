import { newId } from "./newId"
import { readAll, remove, write } from "./database"
import { BadData, readDate, readLayout, readObject, readText } from "./parse"
import { EMPTY_LAYOUT, type Layout } from "./layout"

export type SavedLayout = { version: 1; id: string; name: string; layout: Layout; savedAt: string }

function readSavedLayout(value: unknown): SavedLayout {
  const s = readObject(value, "A saved layout")
  if (s.version !== 1) throw new BadData("A saved layout is from another version of the app.")
  return {
    version: 1,
    id: readText(s.id, "An id", 64),
    name: readText(s.name, "A layout's name", 80),
    layout: readLayout(s.layout),
    savedAt: readDate(s.savedAt, "A layout's date"),
  }
}

export async function listLayouts(): Promise<SavedLayout[]> {
  const found = (await readAll("layouts")).flatMap((item) => {
    try {
      return [readSavedLayout(item)]
    } catch (e) {
      if (!(e instanceof BadData)) throw e
      console.warn("Skipped a saved layout:", e.message)
      return []
    }
  })
  return found.sort((a, b) => b.savedAt.localeCompare(a.savedAt))
}

export const saveLayout = (name: string, layout: Layout): Promise<void> =>
  write("layouts", { version: 1, id: newId(), name, layout, savedAt: new Date().toISOString() } satisfies SavedLayout)

export const deleteLayout = (id: string): Promise<void> => remove("layouts", id)

const CURRENT = "current-layout"

/** The layout being worked on, so that a reload keeps it. */
export function loadCurrentLayout(): Layout {
  try {
    const text = localStorage.getItem(CURRENT)
    return text === null ? EMPTY_LAYOUT : readLayout(JSON.parse(text))
  } catch {
    return EMPTY_LAYOUT
  }
}

export function keepCurrentLayout(layout: Layout): void {
  try {
    localStorage.setItem(CURRENT, JSON.stringify(layout))
  } catch {
    // Storage is blocked or full. The table still works until the page closes.
  }
}
