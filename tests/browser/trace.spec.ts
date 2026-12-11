import type { Page } from "@playwright/test"
import { distance, pocketById, type PocketId, type Point } from "../../src/table/geometry"
import type { BallId } from "../../src/table/layout"
import { ballAt, expect, keptLayout, test } from "../support/app"
import { PHOTOS, type Camera } from "../support/camera"
import { drawPhoto } from "../support/photo"

const BALLS: [BallId, Point][] = [
  ["cue", { x: -0.6, y: 0.2 }],
  [1, { x: 0.1, y: -0.35 }],
  [6, { x: 0.75, y: 0.3 }],
  [9, { x: -0.1, y: 0.1 }],
]
const CORNERS: Record<"end" | "side", PocketId[]> = {
  end: ["top-left", "top-right", "bottom-right", "bottom-left"],
  side: ["bottom-left", "top-left", "top-right", "bottom-right"],
}

async function tapPhoto(page: Page, photo: Camera, pixel: Point): Promise<void> {
  const view = page.getByRole("img", { name: /^Your photo/ })
  await view.scrollIntoViewIfNeeded()
  const box = await view.boundingBox()
  if (!box) throw new Error("No photo")
  await page.mouse.click(box.x + (pixel.x / photo.width) * box.width, box.y + (pixel.y / photo.height) * box.height)
}

async function trace(page: Page, from: "end" | "side"): Promise<void> {
  const photo = PHOTOS[from]
  await page.goto("./#/trace")
  await page.getByRole("button", { name: from === "end" ? "At an end" : "At a side" }).click()
  const buffer = await drawPhoto(page, photo, BALLS)
  await page.getByLabel("Photo of the table").setInputFiles({ name: "table.png", mimeType: "image/png", buffer })
  for (const id of CORNERS[from]) {
    const { x, y } = pocketById(id).hole.centre
    await tapPhoto(page, photo, photo.toPixel(x, y))
  }
  for (const [ball, at] of BALLS) {
    await tapPhoto(page, photo, photo.toPixel(at.x, at.y))
    await page.getByRole("group", { name: "Ball numbers" }).getByRole("button", { name: ball === "cue" ? "Cue ball" : `${ball} ball`, exact: true }).click()
  }
}

for (const from of ["end", "side"] as const) {
  test(`copies a table photographed from the ${from}`, async ({ page }) => {
    await trace(page, from)
    await page.getByRole("button", { name: "Use this table" }).click()
    await expect(page.getByRole("heading", { name: "Shot helper" })).toBeVisible()
    const layout = await keptLayout(page)
    expect(layout.balls).toHaveLength(BALLS.length)
    for (const [ball, at] of BALLS) expect(distance(ballAt(layout, ball), at)).toBeLessThan(0.04)
  })
}

test("saves a traced table as a drill, with its photo only when asked", async ({ page }) => {
  await trace(page, "side")
  await page.getByLabel("Attach the photo if I save a drill").check()
  await page.getByRole("button", { name: "Save as a drill" }).click()
  await expect(page.getByRole("heading", { name: "Edit drill" })).toBeVisible()
  await page.getByRole("button", { name: "Close" }).click()
  await expect(page.getByRole("img", { name: /^Reference picture 1/ })).toBeVisible()
})

test("explains crossed corners and files that are not pictures", async ({ page }) => {
  await page.goto("./#/trace")
  await page.getByRole("button", { name: "At a side" }).click()
  await page.getByLabel("Photo of the table").setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a picture") })
  await expect(page.getByRole("alert")).toContainText("could not be opened as a picture")
  const photo = PHOTOS.side
  const buffer = await drawPhoto(page, photo, [])
  await page.getByLabel("Photo of the table").setInputFiles({ name: "table.png", mimeType: "image/png", buffer })
  for (const id of ["bottom-left", "top-right", "top-left", "bottom-right"] as const) {
    const { x, y } = pocketById(id).hole.centre
    await tapPhoto(page, photo, photo.toPixel(x, y))
  }
  await expect(page.getByRole("alert")).toContainText("Those four corners do not make a table")
  await page.getByRole("button", { name: "Start again" }).click()
  await expect(page.getByRole("status")).toContainText("tap the near left pocket")
})
