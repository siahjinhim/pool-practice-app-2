import react from "@vitejs/plugin-react"
import { defineConfig } from "vite"

export default defineConfig({
  // Relative links, so the built app works from any folder on any host.
  base: "./",
  plugins: [react()],
  worker: { format: "es" },
})
