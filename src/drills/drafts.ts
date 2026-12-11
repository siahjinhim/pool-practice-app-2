import { readDrill } from "./parse"
import type { Drill } from "./model"

/*
 * Unfinished edits are kept in this browser so that a reload or a stray tap on
 * Back does not lose a drawing. Storage may be blocked, and then drafts are
 * simply not kept.
 */
const key = (id: string): string => `drill-draft:${id}`

export function saveDraft(id: string, drill: Drill): void {
  try {
    localStorage.setItem(key(id), JSON.stringify(drill))
  } catch {
    // Blocked or full. The editor still works.
  }
}

export function loadDraft(id: string): Drill | null {
  try {
    const text = localStorage.getItem(key(id))
    return text === null ? null : readDrill(JSON.parse(text))
  } catch {
    return null
  }
}

export function clearDraft(id: string): void {
  try {
    localStorage.removeItem(key(id))
  } catch {
    // Nothing was stored.
  }
}
