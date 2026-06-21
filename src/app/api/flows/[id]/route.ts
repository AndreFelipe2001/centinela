import { NextResponse } from "next/server"
import { requireSession } from "@/lib/auth-guard"
import { prisma } from "@/lib/prisma"

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireSession()
  if (response) return response

  const { id } = await params
  const { name, groupId, type, status, description, config } = await req.json()
  const flow = await prisma.flow.update({
    where: { id },
    data: {
      name,
      groupId,
      type,
      status,
      description,
      config: config ?? undefined,
    },
  })
  return NextResponse.json(flow)
}

export async function DELETE(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { response } = await requireSession()
  if (response) return response

  const { id } = await params
  await prisma.flow.delete({ where: { id } })
  return NextResponse.json({ success: true })
}
