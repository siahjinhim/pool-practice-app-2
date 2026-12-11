import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv } from "vite"

/** Everything in the build is public, so a secret key must never get this far. */
function refuseSecretKeys(key: string): void {
  const [, payload = ""] = key.split(".")
  const claims = Buffer.from(payload, "base64url").toString()
  if (key.startsWith("sb_secret_") || claims.includes("service_role")) {
    throw new Error("VITE_SUPABASE_PUBLISHABLE_KEY holds a SECRET key. Use the publishable key, and replace the secret one in Supabase.")
  }
}

export default defineConfig(({ mode }) => {
  refuseSecretKeys(loadEnv(mode, process.cwd()).VITE_SUPABASE_PUBLISHABLE_KEY ?? "")
  return {
    // Relative links, so the built app works from any folder on any host.
    base: "./",
    plugins: [react()],
    worker: { format: "es" },
    build: { chunkSizeWarningLimit: 800 },
  }
})
