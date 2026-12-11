import { readDrill } from "./parse"
import type { Drill } from "./model"
import starterData from "./starterDrills.json"
import type { DrillStore } from "./store"
import { newId } from "../table/newId"

/** Original drills that come with the app. Their paths are simulated by scripts/make-starter-drills.ts. */
export const starterDrills = (): Drill[] => starterData.map(readDrill)

/** Add the starter drills you do not have yet. Returns how many were added. */
export async function addStarterDrills(store: DrillStore): Promise<number> {
  const names = new Set((await store.listDrills()).filter((d) => d.mine).map((d) => d.name))
  const missing = starterDrills().filter((d) => !names.has(d.name))
  for (const drill of missing) {
    const now = new Date().toISOString()
    await store.saveDrill({ ...drill, id: newId(), createdAt: now, updatedAt: now })
  }
  return missing.length
}

const SEEDED = "starter-drills-added"

/** On the very first visit, start with the starter drills instead of an empty page. */
export async function addStartersOnFirstVisit(store: DrillStore): Promise<void> {
  // Two tabs opened together must not both add them. Locks are missing on pages without https.
  if ("locks" in navigator) await navigator.locks.request(SEEDED, () => seed(store))
  else await seed(store)
}

async function seed(store: DrillStore): Promise<void> {
  try {
    if (localStorage.getItem(SEEDED) !== null) return
    localStorage.setItem(SEEDED, "yes")
  } catch {
    return
  }
  if ((await store.listDrills()).length === 0) await addStarterDrills(store)
}
