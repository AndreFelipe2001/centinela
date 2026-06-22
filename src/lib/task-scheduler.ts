import "server-only"
import { setTimeout as sleep } from "node:timers/promises"
import { startInlineScrapingWorker } from "@/lib/scraping-worker"
import { processDueScheduledTasksService } from "@/services/task-scheduler-service"

type SchedulerState = {
  started: boolean
  promise?: Promise<void>
}

const globalForTaskScheduler = globalThis as typeof globalThis & {
  __centinelaTaskScheduler?: SchedulerState
}

function getSchedulerState() {
  globalForTaskScheduler.__centinelaTaskScheduler ??= {
    started: false,
  }

  return globalForTaskScheduler.__centinelaTaskScheduler
}

export function startInlineTaskScheduler() {
  const state = getSchedulerState()

  if (state.started) {
    return state.promise
  }

  state.started = true
  state.promise = (async () => {
    while (true) {
      try {
        const triggered = await processDueScheduledTasksService()
        if (triggered > 0) {
          void startInlineScrapingWorker()
          await sleep(1_000)
          continue
        }

        await sleep(15_000)
      } catch {
        await sleep(15_000)
      }
    }
  })()

  return state.promise
}
