const { spawnSync } = require("node:child_process")
const { resolve } = require("node:path")

const tool = process.argv[2]
const args = process.argv.slice(3)

if (!tool) {
  console.error("Usage: node scripts/run-scraping-engine.cjs <tool> [...args]")
  process.exit(1)
}

const rootDir = resolve(__dirname, "..")
const engineDir = resolve(rootDir, "packages/scraping-engine")
const scrapingStorageDir = resolve(rootDir, "artifacts/scraping-storage")
const env = {
  ...process.env,
  CRAWLEE_STORAGE_DIR: process.env.CRAWLEE_STORAGE_DIR || scrapingStorageDir,
}

const rewrittenArgs = args
  .filter((arg) => arg !== "--")
  .map((arg) => {
    if (arg === "../../tsconfig.scraping-engine.json") {
      return resolve(rootDir, "tsconfig.scraping-engine.json")
    }

    if (arg === "../../vitest.scraping.config.ts") {
      return resolve(rootDir, "vitest.scraping.config.ts")
    }

    return arg
  })

const packageManagerEntrypoint = process.env.npm_execpath
const result = packageManagerEntrypoint
  ? spawnSync(process.execPath, [packageManagerEntrypoint, "-C", rootDir, "exec", tool, ...rewrittenArgs], {
      cwd: engineDir,
      stdio: "inherit",
      env,
    })
  : spawnSync(process.platform === "win32" ? "pnpm.cmd" : "pnpm", ["-C", rootDir, "exec", tool, ...rewrittenArgs], {
      cwd: engineDir,
      stdio: "inherit",
      env,
      shell: process.platform === "win32",
    })

if (typeof result.status === "number") {
  process.exit(result.status)
}

process.exit(1)
