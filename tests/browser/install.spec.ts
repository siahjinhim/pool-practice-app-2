import { expect, test } from "../support/app"

test("opens and works without internet after the first visit", async ({ page, context }) => {
  await page.goto("./")
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await context.setOffline(true)
  await page.reload()
  await page.getByRole("button", { name: "Place the cue ball" }).focus()
  await page.keyboard.press("Enter")
  await page.getByRole("button", { name: "Place the 2 ball" }).focus()
  await page.keyboard.press("Enter")
  await page.getByRole("button", { name: "Suggest a shot" }).click()
  await expect(page.getByTestId("advice")).toBeVisible()
  await page.getByRole("link", { name: "Drills" }).click()
  await expect(page.getByRole("listitem")).toHaveCount(10)
})

test("can be installed to the home screen", async ({ page, request, baseURL }) => {
  await page.goto("./")
  const link = await page.locator('link[rel="manifest"]').getAttribute("href")
  const manifest = await (await request.get(new URL(link ?? "", baseURL).href)).json()
  expect(manifest).toMatchObject({ display: "standalone", start_url: "./" })
  for (const icon of manifest.icons) {
    const file = await request.get(new URL(icon.src, baseURL).href)
    expect(file.headers()["content-type"]).toBe("image/png")
    const bytes = await file.body()
    expect(`${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`).toBe(icon.sizes)
  }
  const errors = await (await page.context().newCDPSession(page)).send("Page.getInstallabilityErrors")
  // A private test window can never install apps. Nothing else may be in the way.
  expect(errors.installabilityErrors.map((e) => e.errorId).filter((id) => id !== "in-incognito")).toEqual([])
})
