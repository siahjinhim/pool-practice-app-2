import { defineConfig, devices } from "@playwright/test"

const phone = devices["Pixel 7"]

export default defineConfig({
  testDir: "tests/browser",
  forbidOnly: Boolean(process.env.CI),
  workers: 4,
  reporter: [["list"]],
  // The installed Google Chrome, so that no separate browser has to be downloaded.
  use: { baseURL: "http://localhost:4199", channel: "chrome", trace: "retain-on-failure" },
  // The real production build, as members will get it.
  webServer: {
    command: "npm run build && npx vite preview --port 4199 --strictPort",
    url: "http://localhost:4199",
    reuseExistingServer: false,
    timeout: 120_000,
  },
  projects: [
    { name: "computer", use: { viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { viewport: phone.viewport, deviceScaleFactor: 2, hasTouch: true, isMobile: true, userAgent: phone.userAgent } },
  ],
})
