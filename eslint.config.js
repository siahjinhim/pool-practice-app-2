import js from "@eslint/js"
import reactHooks from "eslint-plugin-react-hooks"
import tseslint from "typescript-eslint"

// The app has four parts that must stay separate (see docs/brief.md, section 8).
const boundary = (files, banned, why) => ({
  files,
  rules: {
    "no-restricted-imports": ["error", { patterns: [{ group: banned, message: why }] }],
  },
})

export default tseslint.config(
  { ignores: ["dist", "dist-*", "coverage", "playwright-report", "test-results", "public"] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  reactHooks.configs.flat.recommended,
  {
    rules: {
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_" }],
    },
  },
  { files: ["src/app/serviceWorker.js"], languageOptions: { globals: { self: "readonly", caches: "readonly", fetch: "readonly", Response: "readonly", __FILES__: "readonly" } } },
  boundary(["src/table/**"], ["**/drills/**", "**/physics/**", "**/shots/**", "**/club/**", "**/trace/**"], "The shared table must not depend on any feature."),
  boundary(["src/drills/**"], ["**/physics/**", "**/shots/**"], "Drills must not depend on physics or shot advice."),
  boundary(["src/physics/**"], ["**/drills/**", "**/shots/**", "**/club/**", "**/trace/**"], "Physics must stay replaceable and know nothing about features."),
  boundary(["src/shots/**"], ["**/drills/**", "**/club/**", "**/physics/engine/**"], "Use src/physics/simulate.ts, never the engine's internals."),
)
