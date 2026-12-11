import { readFileSync } from "node:fs"
import type { Browser, Page } from "@playwright/test"
import { newId } from "../../src/table/newId"
import { expect, test } from "../support/app"
import { openClubDatabase, type ClubDatabase, type Person } from "../support/clubDatabase"
import { connect, FAKE_URL } from "../support/fakeSupabase"
import { plainPicture } from "../support/photo"

const person = (name: string): Person => ({ id: newId(), name: `${name} Example`, email: `${name.toLowerCase()}@example.com` })
const [admin, ben, cat] = [person("Ada"), person("Ben"), person("Cat")]

async function openClub(): Promise<ClubDatabase> {
  const club = await openClubDatabase()
  for (const p of [admin, ben, cat]) await club.signUp(p)
  await club.db.query("insert into invites (email, is_admin) values ($1, true), ($2, false)", [admin.email, ben.email])
  return club
}

/** Each person has their own browser. */
async function visit(browser: Browser, club: ClubDatabase, who: Person, baseURL?: string): Promise<Page> {
  const context = await browser.newContext({ baseURL })
  await connect(context, club, who)
  const page = await context.newPage()
  page.on("pageerror", (e) => {
    throw e
  })
  await page.goto("./#/club")
  await page.getByRole("button", { name: "Sign in with Google" }).click()
  return page
}

test("the whole club story: invite, share, favourite, copy, unshare, back up and remove", async ({ browser, baseURL }) => {
  test.setTimeout(90_000)
  const club = await openClub()

  // Ben is invited. He brings the drills from his device into his account.
  const bens = await visit(browser, club, ben, baseURL)
  await expect(bens.getByText("Signed in as Ben Example")).toBeVisible()
  await expect(bens.getByRole("heading", { name: "Members" })).toBeHidden()
  await bens.getByRole("button", { name: "Copy them into my account" }).click()
  await expect(bens.getByText("Copied 10 drills into your account. 0 already there.")).toBeVisible()
  await bens.getByRole("button", { name: "Copy them into my account" }).click()
  await expect(bens.getByText("Copied 0 drills into your account. 10 already there.")).toBeVisible()

  // He adds a picture, then shares one drill.
  await bens.getByRole("link", { name: "Drills" }).click()
  await expect(bens.getByRole("link", { name: /Short draw/ })).toContainText("Private")
  await bens.getByRole("link", { name: /Short draw/ }).click()
  await bens.getByLabel("Picture to add").setInputFiles(await plainPicture(bens, 40, 30))
  await expect(bens.getByRole("img", { name: /^Reference picture 1/ })).toBeVisible()
  await bens.getByLabel(/^Share with signed-in club members/).check()
  await expect(bens.getByLabel(/^Share with signed-in club members/)).toBeChecked()

  // Cat has a Google account but no invite.
  const cats = await visit(browser, club, cat, baseURL)
  await expect(cats.getByText("cat@example.com has no invite yet")).toBeVisible()
  await cats.getByRole("link", { name: "Drills" }).click()
  await expect(cats.getByText("By Ben Example")).toBeHidden()

  // Ada, the admin, invites Cat.
  const adas = await visit(browser, club, admin, baseURL)
  await adas.getByLabel("Google email address").fill("Cat@Example.com")
  await adas.getByRole("button", { name: "Invite", exact: true }).click()
  await expect(adas.getByRole("list", { name: "Waiting to join" })).toContainText("cat@example.com")
  await adas.getByLabel("Google email address").fill("ben@example.com")
  await adas.getByRole("button", { name: "Invite", exact: true }).click()
  await expect(adas.getByRole("alert")).toHaveText("That person is already a member.")

  // Cat now gets in, sees only the shared drill, favourites it, logs practice and copies it.
  await cats.getByRole("link", { name: "Club" }).click()
  await cats.getByRole("button", { name: "Check again" }).click()
  await expect(cats.getByText("Signed in as Cat Example")).toBeVisible()
  await cats.getByRole("link", { name: "Drills" }).click()
  await expect(cats.getByRole("listitem")).toHaveCount(1)
  await cats.getByRole("link", { name: /Short draw/ }).click()
  await expect(cats.getByText("By Ben Example")).toBeVisible()
  await expect(cats.getByRole("img", { name: /^Reference picture 1/ })).toBeVisible()
  await expect(cats.getByRole("link", { name: "Edit" })).toBeHidden()
  await expect(cats.getByRole("button", { name: "Delete drill" })).toBeHidden()
  await cats.getByRole("button", { name: "Add to favourites" }).click()
  await expect(cats.getByRole("button", { name: "★ Favourite" })).toBeVisible()
  await cats.getByRole("button", { name: "One more success" }).click()
  await cats.getByRole("button", { name: "Save attempt" }).click()
  await expect(cats.getByText("1/10")).toBeVisible()
  await cats.getByRole("button", { name: "Make my own copy" }).click()
  await expect(cats.getByRole("heading", { name: "Short draw (copy)" })).toBeVisible()
  await expect(cats.getByRole("img", { name: /^Reference picture 1/ })).toBeVisible()
  await cats.getByRole("link", { name: "All drills" }).click()
  await cats.locator("label", { hasText: "Show" }).getByRole("combobox").selectOption("Favourites")
  await expect(cats.getByRole("listitem")).toHaveCount(1)

  // Ben sees neither Cat's practice nor her private copy. He stops sharing.
  await bens.reload()
  await expect(bens.getByText("No attempts yet.")).toBeVisible()
  await bens.getByLabel(/^Share with signed-in club members/).uncheck()
  await expect(bens.getByLabel(/^Share with signed-in club members/)).not.toBeChecked()
  await cats.reload()
  await expect(cats.getByRole("listitem")).toHaveCount(1)
  await expect(cats.getByRole("link", { name: /Short draw \(copy\)/ })).toBeVisible()

  // Ada's backup has everything, with owners but no practice history.
  const [saved] = await Promise.all([adas.waitForEvent("download"), adas.getByRole("button", { name: "Back up every drill" }).click()])
  const backup = JSON.parse(readFileSync(await saved.path(), "utf8"))
  expect(backup.drills).toHaveLength(11)
  expect(backup.images).toHaveLength(2)
  expect(backup.attempts).toEqual([])
  expect(new Set(Object.values(backup.owners))).toEqual(new Set(["Ben Example", "Cat Example"]))

  // Ada removes Ben, who is shut out on his next visit.
  await adas.reload()
  await adas.getByRole("button", { name: "Remove Ben Example…" }).click()
  await adas.getByRole("button", { name: "Remove Ben Example", exact: true }).click()
  await expect(adas.getByText("Ben Example can no longer use the club")).toBeVisible()
  await bens.goto("./#/club")
  await bens.reload()
  await expect(bens.getByText("ben@example.com has no invite yet")).toBeVisible()
  await bens.getByRole("button", { name: "Sign out" }).click()
  await expect(bens.getByRole("button", { name: "Sign in with Google" })).toBeVisible()
  await club.db.close()
})

test("an admin can delete a shared drill with its pictures", async ({ browser, baseURL }) => {
  const club = await openClub()
  const bens = await visit(browser, club, ben, baseURL)
  await bens.getByRole("button", { name: "Copy them into my account" }).click()
  await expect(bens.getByText("Copied 10 drills")).toBeVisible()
  await bens.getByRole("link", { name: "Drills" }).click()
  await bens.getByRole("link", { name: /Long stop shot/ }).click()
  await bens.getByLabel("Picture to add").setInputFiles(await plainPicture(bens, 40, 30))
  await expect(bens.getByRole("img", { name: /^Reference picture 1/ })).toBeVisible()
  await bens.getByLabel(/^Share with signed-in club members/).check()
  const adas = await visit(browser, club, admin, baseURL)
  await expect(adas.getByText("Signed in as Ada Example")).toBeVisible()
  await adas.getByRole("link", { name: "Drills" }).click()
  await adas.getByRole("link", { name: /Long stop shot/ }).click()
  await adas.getByRole("button", { name: "Delete drill" }).click()
  await adas.getByRole("button", { name: "Delete for good" }).click()
  await expect(adas.getByText("No drills yet.")).toBeVisible()
  expect((await club.db.query("select * from storage.objects")).rows).toEqual([])
  await bens.getByRole("link", { name: "All drills" }).click()
  await bens.reload()
  await expect(bens.getByRole("listitem")).toHaveCount(9)
  await club.db.close()
})

test("shows why sign-in did not finish, and keeps working on this device", async ({ page, context }) => {
  const club = await openClub()
  await connect(context, club, "cancels")
  await page.goto("./#/club")
  await page.getByRole("button", { name: "Sign in with Google" }).click()
  await expect(page.getByRole("alert")).toContainText("The user did not consent")
  await page.getByRole("link", { name: "Drills" }).click()
  await expect(page.getByRole("listitem")).toHaveCount(10)
  await club.db.close()
})

test("explains a paused club server, keeps working on this device, and recovers", async ({ browser, baseURL }) => {
  const club = await openClub()
  const bens = await visit(browser, club, ben, baseURL)
  await expect(bens.getByText("Signed in as Ben Example")).toBeVisible()
  let paused = true
  await bens.context().route(`${FAKE_URL}/**`, (route) =>
    paused
      ? route.fulfill({ status: 503, headers: { "access-control-allow-origin": "*" }, contentType: "text/html", body: "<html>Paused</html>" })
      : route.fallback(),
  )
  await bens.reload()
  await expect(bens.getByRole("alert")).toContainText("the club's server may be paused", { timeout: 15_000 })
  await bens.getByRole("link", { name: "Drills" }).click()
  await expect(bens.getByRole("listitem")).toHaveCount(10)
  paused = false
  await bens.getByRole("link", { name: "Club" }).click()
  await bens.getByRole("button", { name: "Try again" }).click()
  await expect(bens.getByText("Signed in as Ben Example")).toBeVisible()
  await club.db.close()
})
