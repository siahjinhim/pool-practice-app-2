/** Draws a suggestion for every example layout into docs/shot-review.md. Run with: npm run shot-review */
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs"
import { chromium } from "@playwright/test"
import { renderToStaticMarkup } from "react-dom/server"
import { cueBallRails } from "../src/shots/judge"
import { explain } from "../src/shots/explain"
import { recommend } from "../src/shots/recommend"
import { ShotOverlay, StartingBalls } from "../src/shots/ShotOverlay"
import { pocketName } from "../src/table/pocketNames"
import { describePower, describeSpin } from "../src/table/strike"
import { TableView } from "../src/table/TableView"
import { EXAMPLE_LAYOUTS } from "./shot-layouts"

const NOTES = "docs/shot-review-notes.json"
const notes: Record<string, string> = existsSync(NOTES) ? JSON.parse(readFileSync(NOTES, "utf8")) : {}

mkdirSync("docs/shots", { recursive: true })
const browser = await chromium.launch({ channel: "chrome" })
const page = await browser.newPage({ viewport: { width: 1000, height: 547 } })
const sections: string[] = []

for (const [i, { name, layout }] of EXAMPLE_LAYOUTS.entries()) {
  const started = performance.now()
  const advice = recommend(layout)
  const ms = Math.round(performance.now() - started)
  const number = String(i + 1).padStart(2, "0")
  if (advice.kind === "none") {
    sections.push(`## ${i + 1}. ${name}\n\n${advice.message}\n`)
    console.log(number, name, ms, advice.message)
    continue
  }
  const s = advice.suggestion
  const svg = renderToStaticMarkup(
    <TableView label={name} width={1000}>
      <ShotOverlay suggestion={s} showPlan />
      <StartingBalls suggestion={s} />
    </TableView>,
  )
  await page.setContent(`<body style="margin:0;background:#14171a">${svg}</body>`)
  await page.screenshot({ path: `docs/shots/${number}.png` })

  const rails = cueBallRails(s.simulation).after.length
  const kind = { pot: "Pot", kick: `${s.railsBeforeContact}-rail kick (approximate)`, hit: "Legal hit only" }[s.kind]
  const rows = [
    `- **Shot:** ${kind} on the ${s.target}`,
    `- **Spin:** ${describeSpin(s.strike)}`,
    `- **Power:** ${describePower(s.strike.power)}`,
    `- **Cue ball rails after contact:** ${rails}`,
    `- **Reason shown:** ${explain(s)}`,
    `- **Then:** ${s.plan.map((p) => `the ${p.target} in the ${pocketName(p.pocket, "landscape")}`).join(", ") || "no plan"}${s.planNote ? `. ${s.planNote}` : ""}`,
  ]
  if (notes[name]) rows.push(`- **My check:** ${notes[name]}`)
  sections.push(`## ${i + 1}. ${name}\n\n![${name}](shots/${number}.png)\n\n${rows.join("\n")}\n`)
  console.log(number, name, `${ms}ms |`, kind, s.pocket ?? "", "|", describeSpin(s.strike), "|", s.strike.power, "| rails", rails, "|", s.plan.map((p) => `${p.target}>${p.pocket}`).join(", "), s.planNote ?? "")
}
await browser.close()

writeFileSync(
  "docs/shot-review.md",
  `# Shot review

Each picture shows what the shot helper suggests for one example layout. The pictures are made by \`npm run shot-review\`, using the same code as the app.

How to read them: the dotted cream line is the cue ball, the solid yellow line is the object ball, the dashed ring is where to aim (the ghost ball), the shaded area is where the cue ball should stop, and the fainter lines are the rough plan for the next two balls.

${sections.join("\n")}`,
)
