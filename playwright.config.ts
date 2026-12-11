import { defineConfig, devices } from "@playwright/test"

const pixel = devices["Pixel 7"]
const computer = { viewport: { width: 1440, height: 900 } }
const phone = { viewport: pixel.viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: pixel.userAgent }

// The real production build twice, in two folders of one site: once as anyone gets it, once with club settings.
const site = "http://localhost:4199"
const alone = `${site}/alone/`
const club = `${site}/club/`
const build = (folder: string): string => `npx vite build --mode test-${folder} --outDir dist-test/${folder} --emptyOutDir`

export default defineConfig({
  testDir: "tests/browser",
  forbidOnly: Boolean(process.env.CI),
  workers: 4,
  reporter: [["list"]],
  // The installed Google Chrome, so that no separate browser has to be downloaded.
  use: { channel: "chrome", trace: "retain-on-failure" },
  webServer: {
    command: `${build("alone")} && ${build("club")} && npx vite preview --outDir dist-test --port 4199 --strictPort`,
    url: alone,
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    { name: "computer", testIgnore: /club/, use: { ...computer, baseURL: alone } },
    { name: "phone", testIgnore: /club/, use: { ...phone, baseURL: alone } },
    { name: "club on a computer", testMatch: /club/, use: { ...computer, baseURL: club } },
    { name: "club on a phone", testMatch: /club/, use: { ...phone, baseURL: club } },
  ],
})
