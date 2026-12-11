import type { Page } from "@playwright/test"
import { ballStyle } from "../../src/table/ballStyle"
import { BALL_RADIUS, HALF_LENGTH, HALF_WIDTH, POCKETS, type Point } from "../../src/table/geometry"
import type { BallId } from "../../src/table/layout"
import type { Camera } from "./camera"

type Shape = { points: Point[]; colour: string } | { centre: Point; radius: number; colour: string; text: string }

/** Draws what a camera would see, as a PNG file. */
export async function drawPhoto(page: Page, { width, height, toPixel, scaleAt }: Camera, balls: readonly [BallId, Point][]): Promise<Buffer> {
  const rectangle = (x: number, y: number, z: number): Point[] => [
    toPixel(-x, -y, z),
    toPixel(-x, y, z),
    toPixel(x, y, z),
    toPixel(x, -y, z),
  ]
  const round = (c: Point, r: number): Point[] =>
    Array.from({ length: 40 }, (_, i) => toPixel(c.x + r * Math.cos((i * Math.PI) / 20), c.y + r * Math.sin((i * Math.PI) / 20)))
  const shapes: Shape[] = [
    { points: rectangle(HALF_LENGTH + 0.13, HALF_WIDTH + 0.13, 0), colour: "#4a3222" },
    { points: rectangle(HALF_LENGTH, HALF_WIDTH, 0), colour: "#2a7f93" },
    ...POCKETS.map((p) => ({ points: round(p.hole.centre, p.hole.radius), colour: "#050505" })),
    // Further balls first, so that nearer ones cover them.
    ...[...balls]
      .sort((a, b) => scaleAt(a[1]) - scaleAt(b[1]))
      .flatMap(([id, at]): Shape[] => [
        { points: round({ x: at.x + 0.01, y: at.y - 0.01 }, BALL_RADIUS), colour: "#17505c" },
        {
          centre: toPixel(at.x, at.y, BALL_RADIUS),
          radius: BALL_RADIUS * scaleAt(at),
          colour: ballStyle(id).colour,
          text: id === "cue" ? "" : String(id),
        },
      ]),
  ]
  const url = await page.evaluate(
    ({ width, height, shapes }) => {
      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      const c = canvas.getContext("2d")
      if (!c) throw new Error("No canvas")
      c.fillStyle = "#5b5750"
      c.fillRect(0, 0, width, height)
      for (const s of shapes) {
        c.fillStyle = s.colour
        c.beginPath()
        if ("points" in s) s.points.forEach((p) => c.lineTo(p.x, p.y))
        else c.arc(s.centre.x, s.centre.y, s.radius, 0, 7)
        c.fill()
        if ("text" in s) {
          c.fillStyle = "#fff"
          c.font = `700 ${s.radius}px sans-serif`
          c.textAlign = "center"
          c.textBaseline = "middle"
          c.fillText(s.text, s.centre.x, s.centre.y)
        }
      }
      return canvas.toDataURL("image/png")
    },
    { width, height, shapes },
  )
  return Buffer.from(url.slice(url.indexOf(",") + 1), "base64")
}

/** A plain picture file, as large as you like. */
export async function plainPicture(page: Page, width: number, height: number): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const url = await page.evaluate(
    ([w, h]) => {
      const canvas = document.createElement("canvas")
      canvas.width = w
      canvas.height = h
      const c = canvas.getContext("2d")
      if (!c) throw new Error("No canvas")
      c.fillStyle = "#bb3344"
      c.fillRect(0, 0, w, h)
      return canvas.toDataURL("image/png")
    },
    [width, height] as const,
  )
  return { name: "picture.png", mimeType: "image/png", buffer: Buffer.from(url.slice(url.indexOf(",") + 1), "base64") }
}
