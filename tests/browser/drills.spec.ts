import { readFileSync } from "node:fs"
import type { Page } from "@playwright/test"
import type { Point } from "../../src/table/geometry"
import { expect, keptLayout, putBall, screenPoint, table, test } from "../support/app"
import { plainPicture } from "../support/photo"

const drillTable = (page: Page) => table(page, "Drill table")

async function tapTable(page: Page, at: Point): Promise<void> {
  await drillTable(page).scrollIntoViewIfNeeded()
  const p = await screenPoint(drillTable(page), at)
  await page.mouse.click(p.x, p.y)
}
async function dragTable(page: Page, from: Point, to: Point): Promise<void> {
  await drillTable(page).scrollIntoViewIfNeeded()
  const a = await screenPoint(drillTable(page), from)
  const b = await screenPoint(drillTable(page), to)
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move(b.x, b.y, { steps: 6 })
  await page.mouse.up()
}
const tool = (page: Page, name: string) => page.getByRole("group", { name: "Drawing tools" }).getByRole("button", { name, exact: true })

/** Draws a whole drill with every tool. */
async function makeDrill(page: Page, name: string): Promise<void> {
  await page.goto("./#/drills")
  await page.getByRole("link", { name: "New drill" }).click()
  await putBall(page, "cue", { x: -0.4, y: 0 }, drillTable(page))
  await putBall(page, 1, { x: 0.5, y: 0.2 }, drillTable(page))
  await tool(page, "Object ball path").click()
  await dragTable(page, { x: 0.5, y: 0.2 }, { x: 1.2, y: 0.6 })
  await page.getByRole("button", { name: "Finish path" }).click()
  await tool(page, "Cue ball path").click()
  for (const at of [{ x: -0.4, y: 0 }, { x: 0.45, y: 0.18 }, { x: 0.8, y: -0.3 }]) await tapTable(page, at)
  await page.getByRole("button", { name: "Finish path" }).click()
  await tool(page, "Target zone").click()
  await tapTable(page, { x: 0.8, y: -0.3 })
  await tool(page, "Note").click()
  await tapTable(page, { x: -0.8, y: 0.4 })
  await page.getByLabel("Note text").fill("Stay down")
  await page.getByLabel("Name", { exact: true }).fill(name)
  await page.getByLabel("Instructions").fill("Pot the 1 and land in the zone.")
  await page.locator("label", { hasText: "Difficulty" }).getByRole("combobox").selectOption("advanced")
  await page.getByLabel("Tags, separated by commas").fill("Position, test tag")
  await page.getByLabel("Successes").fill("7")
  await page.getByLabel("Say how to hit the cue ball").check()
}

test("draws, saves, finds, practises, duplicates and deletes a drill", async ({ page }) => {
  await makeDrill(page, "My zone drill")
  await page.getByRole("button", { name: "Save drill" }).click()
  await expect(page.getByRole("heading", { name: "My zone drill" })).toBeVisible()
  const drawing = table(page, "Drawing of My zone drill")
  await expect(drawing).toContainText("Stay down")
  await expect(page.getByText("Goal: 7 out of 10")).toBeVisible()

  // Practise it.
  for (let i = 0; i < 8; i++) await page.getByRole("button", { name: "One more success" }).click()
  await page.getByLabel("Note (optional)").fill("Good day")
  await page.getByRole("button", { name: "Save attempt" }).click()
  await expect(page.getByText("8/10 ✓ goal")).toBeVisible()

  // Everything is still there after a reload, and no draft is left behind.
  await page.reload()
  await expect(page.getByText("8/10 ✓ goal")).toBeVisible()
  await expect(page.getByText("Good day")).toBeVisible()
  await page.getByRole("link", { name: "Edit", exact: true }).click()
  await expect(page.getByLabel("Instructions")).toHaveValue("Pot the 1 and land in the zone.")
  await expect(page.getByText("Your unsaved changes were restored.")).toBeHidden()
  await page.getByLabel("Name", { exact: true }).fill("Zone drill two")
  await page.getByRole("button", { name: "Save drill" }).click()
  await expect(page.getByRole("heading", { name: "Zone drill two" })).toBeVisible()

  // Find it.
  await page.getByRole("link", { name: "All drills" }).click()
  await expect(page.getByRole("listitem")).toHaveCount(11)
  await page.getByPlaceholder("Name, instructions or tag").fill("drill zone two")
  await expect(page.getByRole("listitem")).toHaveCount(1)
  await page.getByPlaceholder("Name, instructions or tag").fill("")
  await page.locator("label", { hasText: "Tag" }).getByRole("combobox").selectOption("test tag")
  await expect(page.getByRole("listitem")).toHaveCount(1)
  await page.locator("label", { hasText: "Difficulty" }).getByRole("combobox").selectOption("beginner")
  await expect(page.getByText("No drill matches.")).toBeVisible()
  await page.locator("label", { hasText: "Difficulty" }).getByRole("combobox").selectOption("advanced")

  // Duplicate, then delete the copy.
  await page.getByRole("link", { name: /Zone drill two/ }).click()
  await page.getByRole("button", { name: "Duplicate" }).click()
  await expect(page.getByRole("heading", { name: "Zone drill two (copy)" })).toBeVisible()
  await expect(page.getByText("No attempts yet.")).toBeVisible()
  await page.getByRole("button", { name: "Delete drill" }).click()
  await page.getByRole("button", { name: "Delete for good" }).click()
  await expect(page.getByRole("listitem")).toHaveCount(1)

  // Open the layout in the shot helper.
  await page.getByRole("link", { name: /Zone drill two/ }).click()
  await page.getByRole("button", { name: "Open in shot helper" }).click()
  await expect(page.getByRole("heading", { name: "Shot helper" })).toBeVisible()
  expect((await keptLayout(page)).balls).toHaveLength(2)
})

test("an unfinished drill survives a reload and can be thrown away", async ({ page }) => {
  await makeDrill(page, "Half done")
  await page.reload()
  await expect(page.getByText("Your unsaved changes were restored.")).toBeVisible()
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("Half done")
  await page.getByRole("button", { name: "Discard them" }).click()
  await expect(page.getByLabel("Name", { exact: true })).toHaveValue("")
  await page.reload()
  await expect(page.getByText("Your unsaved changes were restored.")).toBeHidden()
})

test("says what is missing instead of saving an empty drill", async ({ page }) => {
  await page.goto("./#/drills/new")
  await page.getByRole("button", { name: "Save drill" }).click()
  await expect(page.getByRole("alert")).toHaveText("Give the drill a name.")
  await page.getByLabel("Name", { exact: true }).fill("Empty")
  await page.getByRole("button", { name: "Save drill" }).click()
  await expect(page.getByRole("alert")).toHaveText("Put at least one ball on the table.")
})

test("changes, bends and deletes what was drawn", async ({ page }) => {
  await makeDrill(page, "Bends")
  const drawing = drillTable(page)
  await tool(page, "Adjust").click()
  await tapTable(page, { x: 0.85, y: 0.4 })
  await expect(page.getByRole("button", { name: "Delete path" })).toBeVisible()
  await page.getByRole("button", { name: "Make dotted" }).click()
  await expect(page.getByRole("button", { name: "Make solid" })).toBeVisible()
  await dragTable(page, { x: 0.85, y: 0.4 }, { x: 0.8, y: 0.55 })
  await page.getByRole("button", { name: "Smooth curve" }).click()
  await page.getByRole("button", { name: "Delete path" }).click()
  await page.getByRole("button", { name: "Undo" }).click()
  await tapTable(page, { x: -0.8, y: 0.4 })
  await page.getByRole("button", { name: "Delete note" }).click()
  await expect(drawing).not.toContainText("Stay down")
  // A drag that runs far off the table stays saveable.
  await tapTable(page, { x: 0.83, y: -0.27 })
  await dragTable(page, { x: 0.8, y: -0.3 }, { x: 0.8, y: -0.95 })
  await page.getByRole("button", { name: "Save drill" }).click()
  await expect(page.getByRole("heading", { name: "Bends" })).toBeVisible()
  await page.reload()
  await expect(page.getByRole("heading", { name: "Bends" })).toBeVisible()
})

test("keeps reference pictures, even huge ones, and removes them", async ({ page }) => {
  await page.goto("./#/drills")
  await page.getByRole("link", { name: /Short draw/ }).click()
  await page.getByLabel("Picture to add").setInputFiles(await plainPicture(page, 9000, 6000))
  const picture = page.getByRole("img", { name: /^Reference picture 1/ })
  await expect(picture).toBeVisible({ timeout: 15_000 })
  expect(await picture.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([1600, 1067])
  await page.reload()
  await expect(picture).toBeVisible()
  await page.getByLabel("Picture to add").setInputFiles({ name: "x.png", mimeType: "image/png", buffer: Buffer.from("nope") })
  await expect(page.getByRole("alert")).toContainText("could not be opened as a picture")
  await page.getByRole("button", { name: "Remove picture 1" }).click()
  await expect(picture).toBeHidden()
})

test("exports to a file, imports it once, and refuses damaged files", async ({ page, browser, baseURL }) => {
  await page.goto("./#/drills")
  await page.getByRole("link", { name: /Short draw/ }).click()
  await page.getByLabel("Picture to add").setInputFiles(await plainPicture(page, 50, 40))
  await expect(page.getByRole("img", { name: /^Reference picture 1/ })).toBeVisible()
  await page.getByRole("button", { name: "Save attempt" }).click()
  await expect(page.getByText("0/10")).toBeVisible()
  await page.getByRole("link", { name: "All drills" }).click()
  const [saved] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Export my drills" }).click()])
  const buffer = readFileSync(await saved.path())
  const file = { name: "drills.json", mimeType: "application/json", buffer }

  // The same device already has them.
  await page.getByLabel("Drill file to import").setInputFiles(file)
  await expect(page.getByRole("status")).toContainText("Added 0 drills. 10 already here.")

  for (const [bad, reason] of [
    ["not json", "not a drill file"],
    ["{}", "was not exported from this app"],
    [JSON.stringify({ ...JSON.parse(buffer.toString()), version: 99 }), "newer version"],
    [JSON.stringify({ ...JSON.parse(buffer.toString()), drills: [{ version: 1, id: "x" }] }), "goal"],
  ] as const) {
    await page.getByLabel("Drill file to import").setInputFiles({ ...file, buffer: Buffer.from(bad) })
    await expect(page.getByRole("alert")).toContainText(reason)
  }
  await expect(page.getByRole("listitem")).toHaveCount(10)

  // Another device gets the picture and the history too.
  const other = await (await browser.newContext({ baseURL })).newPage()
  await other.goto("./#/drills")
  await other.getByRole("link", { name: /Short draw/ }).click()
  await other.getByRole("button", { name: "Delete drill" }).click()
  await other.getByRole("button", { name: "Delete for good" }).click()
  await expect(other.getByRole("listitem")).toHaveCount(9)
  await other.getByLabel("Drill file to import").setInputFiles(file)
  await expect(other.getByRole("status")).toContainText("Added 10 drills")
  await other.getByRole("link", { name: /Short draw/ }).click()
  await expect(other.getByRole("img", { name: /^Reference picture 1/ })).toBeVisible()
  await expect(other.getByText("0/10")).toBeVisible()
})

test("the starter drills come back when asked, without doubles", async ({ page }) => {
  await page.goto("./#/drills")
  await expect(page.getByRole("listitem")).toHaveCount(10)
  await page.getByRole("button", { name: "Add starter drills" }).click()
  await expect(page.getByRole("status")).toContainText("already have all the starter drills")
  await page.getByRole("link", { name: /Short draw/ }).click()
  await page.getByRole("button", { name: "Delete drill" }).click()
  await page.getByRole("button", { name: "Keep it" }).click()
  await page.getByRole("button", { name: "Delete drill" }).click()
  await page.getByRole("button", { name: "Delete for good" }).click()
  await expect(page.getByRole("listitem")).toHaveCount(9)
  await page.reload()
  await expect(page.getByRole("listitem")).toHaveCount(9)
  await page.getByRole("button", { name: "Add starter drills" }).click()
  await expect(page.getByRole("listitem")).toHaveCount(10)
})

test("an impatient double click makes only one copy", async ({ page }) => {
  await page.goto("./#/drills")
  await page.getByRole("link", { name: /Short draw/ }).click()
  await page.getByRole("button", { name: "Duplicate" }).dblclick()
  await expect(page.getByRole("heading", { name: "Short draw (copy)" })).toBeVisible()
  await page.getByRole("link", { name: "All drills" }).click()
  await expect(page.getByRole("listitem")).toHaveCount(11)
})

test("two tabs opened together on a first visit add the starter drills once", async ({ page, context }) => {
  const other = await context.newPage()
  await Promise.all([page.goto("./#/drills"), other.goto("./#/drills")])
  await expect(page.getByRole("listitem").first()).toBeVisible()
  await expect(other.getByRole("listitem").first()).toBeVisible()
  await page.reload()
  await expect(page.getByRole("listitem")).toHaveCount(10)
})

test("explains when the browser blocks storage, and the shot helper still opens", async ({ page }) => {
  await page.addInitScript(() => {
    const refuse = (): never => {
      throw new DOMException("denied", "SecurityError")
    }
    Object.defineProperty(window, "localStorage", { get: refuse })
    Object.defineProperty(window, "indexedDB", { value: { open: refuse } })
  })
  await page.goto("./")
  await expect(page.getByRole("heading", { name: "Shot helper" })).toBeVisible()
  await page.getByRole("link", { name: "Drills" }).click()
  await expect(page.getByRole("alert")).toContainText("blocked site data can cause this")
})
