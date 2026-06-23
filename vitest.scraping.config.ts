import { defineConfig } from "vitest/config"

export default defineConfig({
  root: "packages/scraping-engine",
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
  cacheDir: "../../node_modules/.vite/scraping-engine",
})
