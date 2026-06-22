import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { ensureBackgroundRuntimeStarted } from "@/lib/background-runtime"
import { prisma } from "@/lib/prisma"
import { buildTaskScheduleData } from "@/services/task-scheduler-service"

type RouteContext = {
  params: Promise<{ id: string }>
}

export async function PUT(req: Request, context: RouteContext) {
  const { response } = await requireSession()
  if (response) return response
  ensureBackgroundRuntimeStarted()

  const { id } = await context.params
  const { frequency, time, status, notes } = await req.json()
  const currentTask = await prisma.task.findUnique({ where: { id } })

  if (!currentTask) {
    return NextResponse.json({ error: "Task not found" }, { status: 404 })
  }

  const nextTaskState = {
    time: time ?? currentTask.time,
    status: status ?? currentTask.status,
  }

  const task = await prisma.task.update({
    where: { id },
    data: {
      ...(frequency !== undefined ? { frequency } : {}),
      ...(time !== undefined ? { time } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(notes !== undefined ? { notes } : {}),
      ...buildTaskScheduleData(nextTaskState),
    },
  })

  return NextResponse.json(task)
}

export async function DELETE(_: Request, context: RouteContext) {
  const { response } = await requireSession()
  if (response) return response
  ensureBackgroundRuntimeStarted()

  const { id } = await context.params
  await prisma.task.delete({ where: { id } })

  return NextResponse.json({ success: true })
}
