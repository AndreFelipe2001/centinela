import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

export async function GET(req: Request) {
  const { response } = await requireSession()
  if (response) return response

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
