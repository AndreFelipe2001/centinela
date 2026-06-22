import cronParser from "cron-parser"
import type { Flow, Task } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { enqueueRealFlowRun } from "@/services/scraping-service"

const DEFAULT_TASK_TIMEZONE = process.env.TASK_SCHEDULER_TIMEZONE?.trim() || "America/Bogota"

function isTaskActive(task: Pick<Task, "status">) {
  return task.status === "Activa"
}

export function computeNextTaskRunAt(cronExpression: string, now = new Date()) {
  const interval = cronParser.parse(cronExpression.trim(), {
    currentDate: now,
    tz: DEFAULT_TASK_TIMEZONE,
  })

  return interval.next().toDate()
}

export function buildTaskScheduleData(task: Pick<Task, "time" | "status">, now = new Date()) {
  return {
    nextRunAt: isTaskActive(task) ? computeNextTaskRunAt(task.time, now) : null,
  }
}

type TaskWithFlow = Task & { flow: Flow | null }

async function triggerScheduledTask(task: TaskWithFlow, now: Date) {
  const nextRunAt = computeNextTaskRunAt(task.time, now)

  const claimed = await prisma.task.updateMany({
    where: {
      id: task.id,
      status: "Activa",
      nextRunAt: task.nextRunAt,
    },
    data: {
      lastRunAt: now,
      nextRunAt,
    },
  })

  if (claimed.count === 0) {
    return false
  }

  if (!task.flow?.config) {
    return true
  }

  await enqueueRealFlowRun(task.flow, {
    triggerReason: "schedule",
  })

  return true
}

export async function processDueScheduledTasksService(now = new Date()) {
  const dueTasks = await prisma.task.findMany({
    where: {
      status: "Activa",
      nextRunAt: {
        lte: now,
      },
    },
    include: {
      flow: true,
    },
    orderBy: {
      nextRunAt: "asc",
    },
    take: 20,
  })

  const unscheduledTasks = await prisma.task.findMany({
    where: {
      status: "Activa",
      nextRunAt: null,
    },
    include: {
      flow: true,
    },
    take: 20,
  })

  let triggered = 0

  for (const task of [...unscheduledTasks, ...dueTasks]) {
    try {
      const didTrigger = await triggerScheduledTask(task, now)
      if (didTrigger) {
        triggered += 1
      }
    } catch {
      await prisma.task.update({
        where: { id: task.id },
        data: {
          nextRunAt: computeNextTaskRunAt(task.time, now),
        },
      })
    }
  }

  return triggered
}
