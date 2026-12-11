import { expect, test as base, type Locator, type Page } from "@playwright/test"
import { HALF_LENGTH, HALF_WIDTH, type Point } from "../../src/table/geometry"
import type { BallId, Layout } from "../../src/table/layout"

/** Every test also checks that the browser console stays free of errors and warnings. */
export const test = base.extend<{ quiet: undefined }>({
  quiet: [
    async ({ page }, use) => {
      const complaints: string[] = []
      page.on("console", (m) => {
        if (m.type() === "error" || m.type() === "warning") complaints.push(m.text())
      })
      page.on("pageerror", (e) => complaints.push(e.message))
      await use(undefined)
      expect(complaints).toEqual([])
    },
    { auto: true },
  ],
})
export { expect }

export const table = (page: Page, name = "Pool table"): Locator => page.getByRole("group", { name, exact: true })

/** Where a table position is on the screen. Phones show the table on its end. */
export async function screenPoint(surface: Locator, { x, y }: Point): Promise<Point> {
  const box = await surface.boundingBox()
  if (!box) throw new Error("The table is not on the screen")
  const across = 2 * (HALF_LENGTH + 0.13)
  const down = 2 * (HALF_WIDTH + 0.13)
  return box.height > box.width
    ? { x: box.x + (0.5 - y / down) * box.width, y: box.y + (0.5 - x / across) * box.height }
    : { x: box.x + (0.5 + x / across) * box.width, y: box.y + (0.5 - y / down) * box.height }
}

const trayName = (id: BallId): string => (id === "cue" ? "Place the cue ball" : `Place the ${id} ball`)

/** Tap a ball in the tray, then tap the table. */
export async function putBall(page: Page, id: BallId, at: Point, surface = table(page)): Promise<void> {
  const tray = page.getByRole("button", { name: trayName(id), exact: true })
  await tray.scrollIntoViewIfNeeded()
  await tray.click()
  await surface.scrollIntoViewIfNeeded()
  const p = await screenPoint(surface, at)
  await page.mouse.click(p.x, p.y)
}

/** The layout the shot helper has kept. */
export const keptLayout = (page: Page): Promise<Layout> =>
  page.evaluate(() => JSON.parse(localStorage.getItem("current-layout") ?? "{}"))

export const ballAt = (layout: Layout, id: BallId): Point => {
  const ball = layout.balls.find((b) => b.id === id)
  if (!ball) throw new Error(`Ball ${id} is not on the table`)
  return ball.position
}
