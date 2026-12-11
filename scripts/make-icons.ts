/** Draws the home screen icons from public/icon.svg. Run with: npx tsx scripts/make-icons.ts */
import { readFileSync } from "node:fs"
import { chromium } from "@playwright/test"

const svg = readFileSync("public/icon.svg", "utf8")
const browser = await chromium.launch({ channel: "chrome" })
for (const size of [180, 192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  // Phones cut icons into circles and other shapes, so the background fills the square and the ball stays in the middle.
  await page.setContent(
    `<style>body{margin:0;background:#1b6573;display:grid;place-items:center;height:100vh}svg{width:76%;height:76%}</style>${svg}`,
  )
  await page.screenshot({ path: `public/icon-${size}.png` })
}
await browser.close()
