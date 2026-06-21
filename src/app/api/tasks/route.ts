import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

export async function GET() {
  const { response } = await requireSession()
  if (response) return response

  const tasks = await prisma.task.findMany({ orderBy: { time: "asc" } })
  return NextResponse.json(tasks)
}

export async function POST(req: Request) {
  const { response } = await requireSession()
  if (response) return response

  const { flowId, frequency, time, status, notes } = await req.json()
  const task = await prisma.task.create({
    data: {
      flowId,
      frequency,
      time,
      status: status ?? "Activa",
      notes: notes ?? "",
    },
  })
  return NextResponse.json(task, { status: 201 })
}
