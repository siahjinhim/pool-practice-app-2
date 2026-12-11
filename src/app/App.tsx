import { useEffect, useState } from "react"
import { backFromSignIn } from "../club/client"
import { ClubPage } from "../club/ClubPage"
import { useClub } from "../club/useClub"
import { DrillsPage } from "../drills/DrillsPage"
import { localStore } from "../drills/localStore"
import { EMPTY_DRAWING, newDrill } from "../drills/model"
import { addStartersOnFirstVisit } from "../drills/starters"
import { ShotPage } from "../shots/ShotPage"
import type { Layout } from "../table/layout"
import { newId } from "../table/newId"
import type { PreparedPicture } from "../table/preparePicture"
import { keepCurrentLayout, loadCurrentLayout } from "../table/savedLayouts"
import { showDate } from "../table/showDate"
import { useHistory } from "../table/useHistory"
import { TracePage } from "../trace/TracePage"
import { HelpPage } from "./HelpPage"
import { go, useRoute } from "./useRoute"

export function App() {
  const route = useRoute()
  const table = useHistory<Layout>(loadCurrentLayout)
  const [seeded, setSeeded] = useState(false)
  const { club, retry } = useClub()
  // Signed-in members see their account. Everyone else sees this device.
  const store = club.status === "member" ? club.store : localStore

  const path = "id" in route ? `${route.page}/${route.id}` : route.page
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [path])
  useEffect(() => {
    if (backFromSignIn) go("club")
  }, [])
  useEffect(() => {
    keepCurrentLayout(table.value)
  }, [table.value])
  useEffect(() => {
    void addStartersOnFirstVisit(localStore)
      .catch((cause: unknown) => console.warn("Could not add the starter drills:", cause))
      .finally(() => setSeeded(true))
  }, [])

  const openLayout = (layout: Layout): void => {
    table.set(layout)
    go("shots")
  }

  const saveTracedDrill = async (layout: Layout, photo: PreparedPicture | null): Promise<void> => {
    const now = new Date()
    const drill = newDrill({ name: `Table from a photo, ${showDate(now)}`, drawing: { ...EMPTY_DRAWING, layout } })
    await store.saveDrill(drill)
    if (photo) {
      const { picture, width, height } = photo
      await store.addImage({ id: newId(), drillId: drill.id, addedAt: now.toISOString(), width, height }, picture)
    }
    go(`drills/${drill.id}/edit`)
  }

  const tab = route.page === "trace" ? "shots" : route.page.includes("drill") ? "drills" : route.page
  const links = [
    { id: "shots", label: "Shot helper" },
    { id: "drills", label: "Drills" },
    ...(club.status === "off" ? [] : [{ id: "club", label: "Club" }]),
    { id: "help", label: "Help" },
  ]

  return (
    <>
      <nav className="top-bar" aria-label="Main">
        <span className="brand">Pool Practice</span>
        {links.map((l) => (
          <a key={l.id} href={`#/${l.id}`} aria-current={tab === l.id ? "page" : undefined}>
            {l.label}
          </a>
        ))}
      </nav>
      <main>
        {route.page === "shots" && <ShotPage table={table} onTrace={() => go("trace")} />}
        {route.page === "trace" && <TracePage onUse={openLayout} onSaveDrill={saveTracedDrill} />}
        {route.page === "club" && <ClubPage club={club} retry={retry} />}
        {route.page === "help" && <HelpPage />}
        {seeded &&
          club.status !== "checking" &&
          (route.page === "drills" || route.page === "drill" || route.page === "edit-drill" || route.page === "new-drill") && (
            <DrillsPage store={store} route={route} go={go} onOpenLayout={openLayout} />
          )}
      </main>
    </>
  )
}
