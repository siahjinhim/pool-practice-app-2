import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import react from "@vitejs/plugin-react"
import { defineConfig, loadEnv, type Plugin } from "vite"

/** Everything in the build is public, so a secret key must never get this far. */
function refuseSecretKeys(key: string): void {
  const [, payload = ""] = key.split(".")
  const claims = Buffer.from(payload, "base64url").toString()
  if (key.startsWith("sb_secret_") || claims.includes("service_role")) {
    throw new Error("VITE_SUPABASE_PUBLISHABLE_KEY holds a SECRET key. Use the publishable key, and replace the secret one in Supabase.")
  }
}

/** Writes the service worker, with the list of files this build made. */
function offline(): Plugin {
  return {
    name: "offline",
    apply: "build",
    generateBundle(_options, bundle) {
      const extra = readdirSync("public")
      const files = ["./", ...extra.map((f) => `./${f}`), ...Object.keys(bundle).filter((f) => !f.endsWith(".html")).map((f) => `./${f}`)]
      // Built files have their contents' fingerprint in their names. The rest are added here.
      const version = createHash("sha256").update(files.join())
      for (const f of [...extra.map((name) => `public/${name}`), "index.html"]) version.update(readFileSync(f))
      const source = readFileSync("src/app/serviceWorker.js", "utf8")
        .replace("__VERSION__", version.digest("hex").slice(0, 12))
        .replace("__FILES__", JSON.stringify(files))
      this.emitFile({ type: "asset", fileName: "sw.js", source })
    },
  }
}

export default defineConfig(({ mode }) => {
  refuseSecretKeys(loadEnv(mode, process.cwd()).VITE_SUPABASE_PUBLISHABLE_KEY ?? "")
  return {
    // Relative links, so the built app works from any folder on any host.
    base: "./",
    plugins: [react(), offline()],
    worker: { format: "es" },
    build: { chunkSizeWarningLimit: 800 },
  }
})
