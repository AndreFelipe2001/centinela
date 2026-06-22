import { config } from "dotenv"
import { resolve } from "node:path"

config({ path: resolve(process.cwd(), ".env.local") })

async function main() {
  const { setTimeout: sleep } = await import("node:timers/promises")
  const { startInlineScrapingWorker } = await import("@/lib/scraping-worker")
  const { processDueScheduledTasksService } = await import(
    "@/services/task-scheduler-service"
  )

  process.stdout.write("task-scheduler-worker: iniciando...\n")
  startInlineScrapingWorker("centinela-scheduler-worker")
  process.stdout.write("task-scheduler-worker: servicio de tareas programadas iniciado correctamente\n")

  while (true) {
    try {
      const triggered = await processDueScheduledTasksService()

      if (triggered > 0) {
        process.stdout.write(`task-scheduler-worker: ${triggered} tarea(s) ejecutada(s)\n`)
        await sleep(1_000)
        continue
      }

      await sleep(15_000)
    } catch (error) {
      process.stderr.write(`task-scheduler-worker: error - ${error}\n`)
      await sleep(15_000)
    }
  }
}

main()
