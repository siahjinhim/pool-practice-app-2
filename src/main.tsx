import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./app/App"
import "./app/app.css"

const root = document.getElementById("root")
if (!root) throw new Error("The page is missing its root element")
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.PROD && "serviceWorker" in navigator) {
  navigator.serviceWorker.register("./sw.js").catch((cause: unknown) => console.warn("The app will not open offline:", cause))
}
