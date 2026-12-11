import { createClient, type SupabaseClient } from "@supabase/supabase-js"

const url: unknown = import.meta.env.VITE_SUPABASE_URL
const key: unknown = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

const arrived = new URLSearchParams(window.location.search)
/** Google sends people back to this page with one of these in the address. */
export const backFromSignIn = arrived.has("code") || arrived.has("error")
export const signInProblem = arrived.has("error") ? (arrived.get("error_description") ?? "Google sign-in did not finish.") : null

if (signInProblem !== null) window.history.replaceState(null, "", window.location.pathname + window.location.hash)

/** Null when the app was built without club settings. Everything then stays on this device. */
export const supabase: SupabaseClient | null =
  typeof url === "string" && url !== "" && typeof key === "string" && key !== ""
    ? createClient(url, key, { auth: { flowType: "pkce", storageKey: "pool-practice-session" } })
    : null
