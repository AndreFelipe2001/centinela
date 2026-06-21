import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

type RouteContext = {
  params: Promise<{ id: string }>
}

export async function PUT(req: Request, context: RouteContext) {
  const { response } = await requireSession()
  if (response) return response

  const { id } = await context.params
  const { frequency, time, status, notes } = await req.json()

  const task = await prisma.task.update({
    where: { id },
    data: {
      ...(frequency !== undefined ? { frequency } : {}),
      ...(time !== undefined ? { time } : {}),
      ...(status !== undefined ? { status } : {}),
      ...(notes !== undefined ? { notes } : {}),
    },
  })

  return NextResponse.json(task)
}

export async function DELETE(_: Request, context: RouteContext) {
  const { response } = await requireSession()
  if (response) return response

  const { id } = await context.params
  await prisma.task.delete({ where: { id } })

  return NextResponse.json({ success: true })
}
