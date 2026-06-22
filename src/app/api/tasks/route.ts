import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { ensureBackgroundRuntimeStarted } from "@/lib/background-runtime"
import { prisma } from "@/lib/prisma"
import { buildTaskScheduleData } from "@/services/task-scheduler-service"

export async function GET(req: Request) {
  const { response } = await requireSession()
  if (response) return response
  ensureBackgroundRuntimeStarted()

  const { searchParams } = new URL(req.url)
  const page = Math.max(1, Number(searchParams.get("page")) || 1)
  const pageSize = Math.min(100, Math.max(1, Number(searchParams.get("pageSize")) || 20))
  const search = searchParams.get("search") || ""

  const where: Record<string, unknown> = {}
  if (search) {
    where.OR = [
      { notes: { contains: search, mode: "insensitive" } },
      { status: { contains: search, mode: "insensitive" } },
      { frequency: { contains: search, mode: "insensitive" } },
    ]
  }

  const [data, total] = await Promise.all([
    prisma.task.findMany({
      where,
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { time: "asc" },
    }),
    prisma.task.count({ where }),
  ])

  return NextResponse.json({ data, total, page, pageSize, totalPages: Math.ceil(total / pageSize) })
}

export async function POST(req: Request) {
  const { response } = await requireSession()
  if (response) return response
  ensureBackgroundRuntimeStarted()

  const { flowId, frequency, time, status, notes } = await req.json()
  const normalizedStatus = status ?? "Activa"
  const task = await prisma.task.create({
    data: {
      flowId,
      frequency,
      time,
      status: normalizedStatus,
      notes: notes ?? "",
      ...buildTaskScheduleData({ time, status: normalizedStatus }),
    },
  })
  return NextResponse.json(task, { status: 201 })
}
