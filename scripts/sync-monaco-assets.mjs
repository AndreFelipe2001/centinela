import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs"
import path from "node:path"

const projectRoot = process.cwd()
const sourceDir = path.join(projectRoot, "node_modules", "monaco-editor", "min", "vs")
const targetDir = path.join(projectRoot, "public", "monaco", "vs")

if (!existsSync(sourceDir)) {
  console.error("No se encontraron los assets de Monaco en node_modules.")
  process.exit(1)
}

mkdirSync(path.dirname(targetDir), { recursive: true })
rmSync(targetDir, { recursive: true, force: true })
cpSync(sourceDir, targetDir, { recursive: true })

console.log(`Monaco listo en ${targetDir}`)
