import { setTimeout as sleep } from "node:timers/promises"
import { processNextScrapingTaskService } from "@/services/scraping-service"

type WorkerState = {
  started: boolean
  promise?: Promise<void>
}

const globalForScrapingWorker = globalThis as typeof globalThis & {
  __centinelaScrapingWorker?: WorkerState
}

function getWorkerState() {
  globalForScrapingWorker.__centinelaScrapingWorker ??= {
    started: false,
  }

  return globalForScrapingWorker.__centinelaScrapingWorker
}

export function startInlineScrapingWorker(workerId = process.env.WORKER_ID ?? "centinela-inline-worker") {
  const state = getWorkerState()

  if (state.started) {
    return state.promise
  }

  state.started = true
  state.promise = (async () => {
    while (true) {
      try {
        const processed = await processNextScrapingTaskService(workerId)
        if (!processed) {
          await sleep(1200)
        }
      } catch {
        await sleep(3000)
      }
    }
  })()

  return state.promise
}
